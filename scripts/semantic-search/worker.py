"""Local sentence embeddings over stdin/stdout. Only --download contacts the Hub."""
import argparse
from contextlib import redirect_stdout
from hashlib import file_digest, sha256
import json
import os
from pathlib import Path
import re
import sys

MODEL = "ricardo-filho/bert-base-portuguese-cased-nli-assin-2"
REVISION = "1946af0f5090676d2aaf4774efb123bdb7735bcd"
WEIGHTS_SHA256 = "64b4ccd3212cb0fcb77f73dc2f42666fa8761264ce89c074be8f6ec2130d617f"
MODEL_FILES = (
    "1_Pooling/config.json", "config.json", "config_sentence_transformers.json",
    "modules.json", "pytorch_model.bin", "sentence_bert_config.json",
    "special_tokens_map.json", "tokenizer.json", "tokenizer_config.json", "vocab.txt",
)
PIPELINE = "canon-semantic-v1"
TARGET_TOKENS = 240
OVERLAP_TOKENS = 32
CONTEXT_TOKENS = 96


def checksum(path):
    with path.open("rb") as contents:
        return file_digest(contents, "sha256").hexdigest()


def fingerprint(path):
    identity = sha256()
    for file in sorted(path.rglob("*")):
        relative = file.relative_to(path)
        if (
            file.is_file()
            and not any(part.startswith(".") for part in relative.parts)
            and file.suffix in {".json", ".safetensors", ".bin", ".txt", ".model", ".spm", ".vocab"}
        ):
            identity.update(json.dumps(relative.as_posix()).encode("ascii"))
            identity.update(checksum(file).encode("ascii"))
    return identity.hexdigest()


def snapshot(download, force_download=False):
    from huggingface_hub import snapshot_download

    return Path(snapshot_download(
        MODEL, revision=REVISION, allow_patterns=list(MODEL_FILES),
        local_files_only=not download, force_download=force_download, token=False,
    ))


def check_cached_model():
    path = snapshot(False)
    if any(not (path / name).is_file() for name in MODEL_FILES):
        raise ValueError("Incomplete model snapshot")
    return checksum(path / "pytorch_model.bin") == WEIGHTS_SHA256


def load_model(path, use_safetensors):
    import torch
    from sentence_transformers import SentenceTransformer

    # Allow stock sentence-transformer modules while preventing local module imports.
    supported_modules = {"Transformer", "Pooling", "Normalize"}
    modules = json.loads((path / "modules.json").read_text(encoding="utf-8"))
    for module in modules:
        namespace, _, name = module["type"].rpartition(".")
        if namespace != "sentence_transformers.models" or name not in supported_modules:
            raise ValueError("Unsupported model module")
        subfolder = Path(module["path"])
        if (
            subfolder.is_absolute()
            or any(part.startswith(".") for part in subfolder.parts)
            or (path / subfolder).resolve() != path / subfolder
            or (name == "Transformer" and subfolder.parts)
        ):
            raise ValueError("Unsupported model folder")

    torch.set_num_threads(min(4, os.cpu_count() or 1))
    model = SentenceTransformer(
        str(path), device="cpu", local_files_only=True, trust_remote_code=False,
        model_kwargs={"use_safetensors": use_safetensors, "device_map": None},
    )
    if not model.tokenizer.is_fast:
        raise ValueError("Model needs a fast tokenizer")
    model.max_seq_length = min(512, model.max_seq_length)
    return model


def prepare_model(download, force_download=False):
    local = None if download else os.environ.get("CANON_SEMANTIC_MODEL_PATH")
    path = (Path(local) if local else snapshot(download, force_download)).resolve(strict=True)
    use_safetensors = bool(local) and (
        (path / "model.safetensors").is_file() or (path / "model.safetensors.index.json").is_file()
    )
    index = path / "model.safetensors.index.json"
    if use_safetensors and index.is_file():
        shards = json.loads(index.read_text(encoding="utf-8"))["weight_map"].values()
        if any(
            Path(name).name != name or name.startswith(".") or not name.endswith(".safetensors")
            for name in shards
        ):
            raise ValueError("Unsupported model shard name")
    if not use_safetensors and checksum(path / "pytorch_model.bin") != WEIGHTS_SHA256:
        raise ValueError("Unverified model weights")

    identity = fingerprint(path) if local else None
    model = load_model(path, use_safetensors)
    if local and identity != fingerprint(path):
        raise ValueError("Model changed during load")
    model_id = f"local:{identity}" if local else f"{MODEL}@{REVISION}"
    return model, f"{PIPELINE}:{model_id}"


def offsets(tokenizer, text):
    return [
        (start, end)
        for start, end in tokenizer(
            text, add_special_tokens=False, return_offsets_mapping=True, verbose=False,
        )["offset_mapping"]
        if start < end
    ]


def shorten(tokenizer, text, budget):
    if budget <= 0:
        return ""
    positions = offsets(tokenizer, text)
    if len(positions) <= budget:
        return text.strip()
    return text[:positions[budget - 1][1]].rstrip()


def passages(tokenizer, text, budget):
    paragraphs = re.split(r"\n[^\S\n]*\n+", text.strip())
    pending = []
    pending_tokens = 0
    for paragraph in paragraphs:
        paragraph = paragraph.strip()
        positions = offsets(tokenizer, paragraph)
        size = len(positions)
        if not size:
            continue
        if pending and pending_tokens + size > budget:
            yield "\n\n".join(pending)
            pending = []
            pending_tokens = 0
        if size <= budget:
            pending.append(paragraph)
            pending_tokens += size
            continue
        overlap = min(OVERLAP_TOKENS, budget // 4)
        start = 0
        while start < size:
            end = min(size, start + budget)
            passage = paragraph[positions[start][0]:positions[end - 1][1]].strip()
            while end > start + 1 and len(offsets(tokenizer, passage)) > budget:
                end -= 1
                passage = paragraph[positions[start][0]:positions[end - 1][1]].strip()
            if passage:
                yield passage
            if end == size:
                break
            start = max(start + 1, end - overlap)
    if pending:
        yield "\n\n".join(pending)


def encode(model, texts):
    return model.encode(
        texts, batch_size=4, normalize_embeddings=True, prompt="",
        show_progress_bar=False,
    ).tolist()


def split_sources(model, sources):
    tokenizer = model.tokenizer
    capacity = model.max_seq_length - tokenizer.num_special_tokens_to_add(pair=False)
    results = []
    for source_index, source in enumerate(sources):
        context = shorten(tokenizer, source["context"], min(CONTEXT_TOKENS, capacity // 4))
        context_size = len(offsets(tokenizer, context))
        # Keep spare tokens for a segment that starts or ends inside a word.
        budget = min(TARGET_TOKENS, capacity - context_size - 4)
        if budget < 1:
            raise ValueError("Model sequence limit is too small")
        for passage in passages(tokenizer, source["text"], budget):
            model_input = f"{context}\n\n{passage}" if context else passage
            if len(offsets(tokenizer, model_input)) > capacity:
                raise ValueError("Passage exceeds model sequence limit")
            results.append({"sourceIndex": source_index, "text": passage, "input": model_input})
    return results


def reply(output, message):
    print(json.dumps(message, allow_nan=False, separators=(",", ":")), file=output, flush=True)


def run(model, key, output):
    reply(output, {"ready": key, "dimensions": model.get_sentence_embedding_dimension()})
    for line in sys.stdin:
        request_id = None
        try:
            request = json.loads(line)
            request_id = request["id"]
            if request["op"] == "query":
                result = encode(model, [request["text"]])[0]
            elif request["op"] == "sources":
                result = split_sources(model, request["sources"])
            elif request["op"] == "vectors":
                result = encode(model, request["texts"])
            else:
                raise ValueError("Unknown operation")
            reply(output, {"id": request_id, "result": result})
        except Exception:
            reply(output, {"id": request_id, "error": "Falha ao calcular vetores da pesquisa semântica."})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    setup = parser.add_mutually_exclusive_group()
    setup.add_argument("--download", action="store_true", help="Baixa e valida a revisão padrão do modelo.")
    setup.add_argument("--check-cache", action="store_true", help="Verifica o cache da revisão padrão.")
    parser.add_argument("--force-download", action="store_true", help="Substitui um cache danificado.")
    args = parser.parse_args()
    if args.force_download and not args.download:
        parser.error("--force-download requer --download")
    offline = "0" if args.download else "1"
    os.environ.update(
        HF_HUB_OFFLINE=offline, TRANSFORMERS_OFFLINE=offline, HF_DATASETS_OFFLINE=offline,
        HF_HUB_DISABLE_TELEMETRY="1", HF_HUB_DISABLE_IMPLICIT_TOKEN="1",
        TOKENIZERS_PARALLELISM="false", DO_NOT_TRACK="1",
    )
    sys.stdin.reconfigure(encoding="utf-8")
    sys.stdout.reconfigure(encoding="utf-8")
    output = sys.stdout
    try:
        with redirect_stdout(sys.stderr):
            if args.check_cache:
                return 0 if check_cached_model() else 2
            model, key = prepare_model(args.download, args.force_download)
            if args.download:
                print(f"Modelo verificado: {key}", file=output)
            else:
                run(model, key, output)
    except Exception:
        print(
            "Não foi possível carregar o modelo da pesquisa semântica. "
            "Confira as dependências e a instalação do modelo.",
            file=sys.stderr,
        )
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
