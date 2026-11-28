/** Tests des calculs de préparation des médias (sans navigateur). */
import { describe, expect, it } from 'vitest'
import { extensionFor, fitWithin, stampText } from './imageProcessing'

describe('fitWithin', () => {
  it('réduit en gardant les proportions', () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 1600, height: 1200 })
    expect(fitWithin(3024, 4032)).toEqual({ width: 1200, height: 1600 })
  })
  it("n'agrandit jamais une petite image", () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 })
  })
})

describe('stampText', () => {
  it('formate logement + date/heure', () => {
    expect(stampText('Studio', new Date(2026, 11, 4, 11, 32))).toBe('Studio · 04/12/2026 11:32')
  })
})

describe('extensionFor', () => {
  it('donne une extension lisible', () => {
    expect(extensionFor('image/jpeg')).toBe('jpg')
    expect(extensionFor('video/quicktime')).toBe('mov')
    expect(extensionFor('video/mp4')).toBe('mp4')
  })
})
