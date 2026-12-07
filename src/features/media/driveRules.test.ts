import { describe, expect, it } from 'vitest'
import { driveFileName, parseDriveFolderId, pickDriveFilesToDelete, type DriveMediaRef } from './driveRules'

const NOW = new Date('2026-12-07T17:00:00Z')
/** Date ISO « il y a n jours ». */
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString()
const media = (id: string, mission: string, kind: 'photo' | 'video', days: number): DriveMediaRef => ({
  id,
  mission_id: mission,
  kind,
  uploaded_at: daysAgo(days),
})

describe('pickDriveFilesToDelete', () => {
  it('ne supprime rien sans mission précédente', () => {
    expect(pickDriveFilesToDelete([media('a', 'cur', 'video', 30)], 'cur', NOW)).toEqual([])
  })

  it('garde toujours la mission précédente, même vieille', () => {
    const others = [media('p1', 'prev', 'video', 40), media('p2', 'prev', 'photo', 40)]
    expect(pickDriveFilesToDelete(others, 'cur', NOW)).toEqual([])
  })

  it("supprime l'avant-dernière mission seulement après 10 jours", () => {
    const others = [
      media('prev', 'm3', 'photo', 2),
      media('old-recent', 'm2', 'photo', 9),
      media('old-11', 'm2', 'photo', 11),
      media('older', 'm1', 'photo', 20),
    ]
    expect(pickDriveFilesToDelete(others, 'cur', NOW).sort()).toEqual(['old-11', 'older'])
  })

  it('garde au plus 2 vidéos des missions précédentes, en supprimant la plus ancienne', () => {
    const others = [
      media('v-prev-a', 'm3', 'video', 1),
      media('v-prev-b', 'm3', 'video', 1.5),
      media('v-old', 'm2', 'video', 3),
      media('photo-old', 'm2', 'photo', 3),
    ]
    expect(pickDriveFilesToDelete(others, 'cur', NOW)).toEqual(['v-old'])
  })

  it('ne touche jamais aux fichiers de la mission en cours', () => {
    const others = [
      media('c1', 'cur', 'video', 0.1),
      media('c2', 'cur', 'video', 0.2),
      media('c3', 'cur', 'video', 0.3),
      media('p1', 'prev', 'video', 1),
    ]
    expect(pickDriveFilesToDelete(others, 'cur', NOW)).toEqual([])
  })

  it('ordonne les missions par dernier envoi', () => {
    // m1 a un envoi plus récent que m2 : m1 est la « précédente », m2 l'avant-dernière.
    const others = [media('m1-a', 'm1', 'photo', 15), media('m1-b', 'm1', 'photo', 1), media('m2-a', 'm2', 'photo', 12)]
    expect(pickDriveFilesToDelete(others, 'cur', NOW)).toEqual(['m2-a'])
  })
})

describe('driveFileName', () => {
  it("nomme le fichier avec la date et l'heure de Paris", () => {
    expect(driveFileName(new Date('2026-12-07T17:42:30Z'), 'mp4')).toBe('2026-12-07 18h42.mp4')
    expect(driveFileName(new Date('2026-07-01T22:05:00Z'), 'jpg')).toBe('2026-07-02 00h05.jpg')
  })
})

describe('parseDriveFolderId', () => {
  it("extrait l'identifiant d'une URL de partage", () => {
    expect(parseDriveFolderId('https://drive.google.com/drive/folders/1rBEdznFEFQUelnROexnqGJlJALn4f8Yy?usp=sharing')).toBe(
      '1rBEdznFEFQUelnROexnqGJlJALn4f8Yy',
    )
    expect(parseDriveFolderId('https://drive.google.com/drive/u/0/folders/1rBEdznFEFQUelnROexnqGJlJALn4f8Yy')).toBe(
      '1rBEdznFEFQUelnROexnqGJlJALn4f8Yy',
    )
    expect(parseDriveFolderId(' 1rBEdznFEFQUelnROexnqGJlJALn4f8Yy ')).toBe('1rBEdznFEFQUelnROexnqGJlJALn4f8Yy')
  })
  it('refuse un texte qui ne contient pas de dossier', () => {
    expect(parseDriveFolderId('https://example.com/abc')).toBeNull()
    expect(parseDriveFolderId('')).toBeNull()
  })
})
