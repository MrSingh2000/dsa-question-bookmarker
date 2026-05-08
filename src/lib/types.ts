export type Difficulty = 'easy' | 'medium' | 'hard'

export interface Bookmark {
  id: string
  url: string
  title: string
  hostname: string
  tags: string[]
  note: string
  createdAt: string
  difficulty?: Difficulty
}

export interface BookmarkPayload {
  url: string
  title: string
  hostname: string
  tags: string[]
  note: string
  difficulty?: Difficulty
}
