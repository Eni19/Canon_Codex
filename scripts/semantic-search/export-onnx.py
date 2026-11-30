"""Prepare the immutable browser model assets before packaging or deployment."""
from hashlib import file_digest
import json
import os
from pathlib import Path
import shutil
import tempfile

from huggingface_hub import snapshot_download
from onnxruntime import InferenceSession
from onnxruntime.quantization import QuantType, quantize_dynamic
import torch
from transformers import AutoModel, AutoTokenizer

ROOT = Path(__file__).resolve().parents[2]
RELEASE = json.loads((ROOT / "src/domain/search/semantic-model.json").read_text())
TOKENIZER_FILES = ("config.json", "tokenizer.json", "tokenizer_config.json")
RUNTIME_FILES = ("ort-wasm-simd-threaded.jsep.mjs", "ort-wasm-simd-threaded.jsep.wasm")


class BertEncoder(torch.nn.Module):
    def __init__(self, model):
        super().__init__()
        self.model = model

    def forward(self, input_ids, attention_mask, token_type_ids):
        return self.model(
            input_ids=input_ids, attention_mask=attention_mask, token_type_ids=token_type_ids,
        ).last_hidden_state


def export_model(snapshot, directory, intermediate):
    tokenizer = AutoTokenizer.from_pretrained(snapshot, local_files_only=True)
    model = AutoModel.from_pretrained(
        snapshot, local_files_only=True, use_safetensors=False, attn_implementation="eager",
    ).eval()
    torch.set_num_threads(min(4, os.cpu_count() or 1))
    tokens = tokenizer(["O arquivo da biblioteca.", "Uma ponte sobre o rio."], return_tensors="pt", padding=True)
    inputs = ("input_ids", "attention_mask", "token_type_ids")
    output = "last_hidden_state"
    fp32 = intermediate / "model.onnx"
    quantized = directory / "onnx/model_quantized.onnx"
    quantized.parent.mkdir()
    with torch.inference_mode():
        torch.onnx.export(
            BertEncoder(model), tuple(tokens[key] for key in inputs), fp32,
            input_names=list(inputs), output_names=[output], opset_version=17,
            dynamic_axes={name: {0: "batch", 1: "sequence"} for name in (*inputs, output)},
            dynamo=False,
        )
    quantize_dynamic(str(fp32), str(quantized), per_channel=True, weight_type=QuantType.QInt8)
    session = InferenceSession(quantized, providers=["CPUExecutionProvider"])
    result = session.run([output], {key: tokens[key].numpy() for key in inputs})[0]
    if result.shape != (*tokens["input_ids"].shape, RELEASE["dimensions"]):
        raise ValueError("Unexpected model output shape")


def main():
    runtime = ROOT / "node_modules/@huggingface/transformers/dist"
    destination = ROOT / "public/semantic-model" / RELEASE["version"]
    if all((destination / file).is_file() for file in (
        *TOKENIZER_FILES, "onnx/model_quantized.onnx", *(f"runtime/{file}" for file in RUNTIME_FILES),
    )):
        print(f"Model assets already prepared in {destination}")
        return
    if destination.exists():
        raise ValueError(f"Incomplete model directory: {destination}")
    for file in RUNTIME_FILES:
        if not (runtime / file).is_file():
            raise FileNotFoundError(f"{runtime / file}. Install project dependencies before exporting.")
    snapshot = Path(snapshot_download(
        RELEASE["model"], revision=RELEASE["revision"],
        allow_patterns=[*TOKENIZER_FILES, "special_tokens_map.json", "vocab.txt", "pytorch_model.bin"],
        token=False,
    ))
    with (snapshot / "pytorch_model.bin").open("rb") as weights:
        if file_digest(weights, "sha256").hexdigest() != RELEASE["weightsSha256"]:
            raise ValueError("The downloaded weights do not match the pinned checkpoint")

    destination.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=destination.parent) as temp:
        intermediate = Path(temp)
        directory = intermediate / "assets"
        directory.mkdir()
        export_model(snapshot, directory, intermediate)
        for file in TOKENIZER_FILES:
            shutil.copyfile(snapshot / file, directory / file)
        (directory / "runtime").mkdir()
        for file in RUNTIME_FILES:
            shutil.copyfile(runtime / file, directory / "runtime" / file)
        directory.rename(destination)
    print(f"Model assets prepared in {destination}")


if __name__ == "__main__":
    main()
