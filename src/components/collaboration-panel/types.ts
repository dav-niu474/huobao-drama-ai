export interface MemberUser {
  id: string
  name: string
  email: string
  avatar: string | null
}

export interface Member {
  id: string
  userId: string
  role: string
  status: string
  joinedAt: string
  user: MemberUser
}

export interface CommentData {
  id: string
  content: string
  resolved: boolean
  createdAt: string
  episodeId?: string
  storyboardId?: string
  parentId?: string | null
  user: {
    name: string
    avatar: string | null
  }
}
