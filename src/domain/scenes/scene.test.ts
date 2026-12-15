import { describe, expect, it } from 'vitest'
import { sceneUsesLocationImage } from './scene'

describe('sceneUsesLocationImage', () => {
  const locationId = '00000000-0000-4000-8000-000000000001'
  const otherLocationId = '00000000-0000-4000-8000-000000000002'
  const coverAssetId = '00000000-0000-4000-8000-000000000010'
  const galleryAssetId = '00000000-0000-4000-8000-000000000020'
  const customAssetId = '00000000-0000-4000-8000-000000000030'

  const location = {
    id: locationId,
    coverAssetId,
    galleryAssetIds: [galleryAssetId],
  }

  it('returns false when the scene has no linked location or location is missing/mismatched', () => {
    expect(sceneUsesLocationImage({ assetId: coverAssetId, width: 800, height: 600 }, location)).toBe(false)
    expect(sceneUsesLocationImage({ locationId, assetId: coverAssetId, width: 800, height: 600 }, undefined)).toBe(false)
    expect(
      sceneUsesLocationImage({ locationId: otherLocationId, assetId: coverAssetId, width: 800, height: 600 }, location),
    ).toBe(false)
  })

  it('returns true when the scene uses the location cover or gallery image', () => {
    expect(sceneUsesLocationImage({ locationId, assetId: coverAssetId, width: 800, height: 600 }, location)).toBe(true)
    expect(sceneUsesLocationImage({ locationId, assetId: galleryAssetId, width: 800, height: 600 }, location)).toBe(true)
  })

  it('returns false when the scene has a linked location but uses a custom image', () => {
    expect(sceneUsesLocationImage({ locationId, assetId: customAssetId, width: 800, height: 600 }, location)).toBe(false)
  })
})
