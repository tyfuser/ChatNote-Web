// ============================================================
// User
// ============================================================

export interface User {
  id: string;
  email: string;
  name: string;
  avatar?: string;
  bio?: string;
  createdAt: string;
  lastSyncAt?: string;
  _count?: {
    conversations: number;
    cards: number;
    categories: number;
  };
}

// ============================================================
// Category
// ============================================================

export interface Category {
  id: string;
  name: string;
  color: string;
  description?: string;
  icon?: string;
  createdAt: string;
  updatedAt: string;
  _count?: {
    conversations: number;
    cards: number;
  };
}

// ============================================================
// Conversation
// ============================================================

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  parts?: MessagePart[];
  timestamp: string;
  isExcluded?: boolean;  // Whether to exclude from mindmap generation
}

export interface MessagePart {
  type: 'text' | 'code' | 'image';
  content: string;
  language?: string;
  url?: string;
}

export interface Conversation {
  id: string;
  externalId?: string;
  platform: 'doubao' | 'chatgpt' | 'gemini' | 'claude' | 'other';
  title: string;
  note?: string;
  category?: Category;
  categoryId?: string;
  messages: Message[];
  createdAt: string;
  updatedAt: string;
  syncedAt?: string;
  isMeaningful?: boolean;  // Whether meaningful for mindmap generation
  annotation?: string;     // User annotation/comment
  _count?: {
    messages: number;
  };
}

// ============================================================
// Knowledge Card
// ============================================================

export interface KnowledgeCard {
  id: string;
  front: string;
  back: string;
  category?: Category;
  categoryId?: string;
  folder?: CardFolder;
  folderId?: string;
  reviewCount: number;
  easeFactor: number;
  interval: number;
  nextReviewAt?: string;
  lastReviewedAt?: string;
  sourceType?: 'conversation' | 'manual';
  sourceId?: string;
  createdAt: string;
  updatedAt: string;
}

export type FolderReviewStatus = 'normal' | 'paused' | 'focused';

export interface CardFolder {
  id: string;
  name: string;
  color?: string;
  icon?: string;
  categoryId: string;
  category?: Category;
  reviewStatus: FolderReviewStatus;
  order: number;
  stats?: FolderStats;
  createdAt: string;
  updatedAt: string;
}

export interface FolderStats {
  total: number;
  dueNow: number;
  reviewedToday: number;
  newCards: number;
}

export interface CardReviewStats {
  total: number;
  dueNow: number;
  reviewedToday: number;
  newCards: number;
}

// ============================================================
// Share & Community
// ============================================================

export interface Share {
  id: string;
  type: 'conversation' | 'card';
  title: string;
  description?: string;
  isPublic: boolean;
  user: Pick<User, 'id' | 'name' | 'avatar'>;
  conversation?: Conversation;
  card?: KnowledgeCard;
  viewCount: number;
  likeCount: number;
  createdAt: string;
  updatedAt: string;
  comments?: Comment[];
  _count?: {
    comments: number;
    likes: number;
    favorites: number;
  };
  isLiked?: boolean;
  isFavorited?: boolean;
}

export interface Comment {
  id: string;
  content: string;
  user: Pick<User, 'id' | 'name' | 'avatar'>;
  parentId?: string;
  replies?: Comment[];
  createdAt: string;
  updatedAt: string;
}

// ============================================================
// AI Assistant
// ============================================================

export interface AIChatSession {
  id: string;
  categoryIds: string[];
  createdAt: string;
  updatedAt: string;
  messages?: AIChatMessage[];
}

export interface AIChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  references?: AIReference[];
  createdAt: string;
}

export interface AIReference {
  conversationId: string;
  conversationTitle: string;
  snippet: string;
}

// ============================================================
// API Response
// ============================================================

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

// ============================================================
// Generated Notes
// ============================================================

export interface GeneratedNote {
  id: string;
  externalId?: string;
  categoryId: string;
  categoryName: string;
  category?: Category;
  markdown: string;
  conversationCount: number;
  provider: string;
  model: string;
  userId: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================
// Sync
// ============================================================

export interface SyncResult {
  created: number;
  updated: number;
  errors: string[];
}

// ============================================================
// Community Posts
// ============================================================

export interface Post {
  id: string;
  title: string;
  content: string;
  user: Pick<User, 'id' | 'name' | 'avatar' | 'bio'>;
  isPublic: boolean;
  allowFork: boolean;
  viewCount: number;
  likeCount: number;
  forkCount: number;
  createdAt: string;
  updatedAt: string;
  tags: PostTag[];
  embeddedNotes?: PostNote[];
  embeddedCards?: PostCard[];
  embeddedCategories?: PostCategory[];
  comments?: PostComment[];
  _count?: {
    comments: number;
    likes: number;
    favorites: number;
  };
  isLiked?: boolean;
  isFavorited?: boolean;
}

export interface PostTag {
  name: string;
}

export interface PostNote {
  generatedNoteId: string;
  generatedNote?: {
    id: string;
    markdown: string;
    categoryName: string;
    conversationCount: number;
    createdAt: string;
  };
  order: number;
}

export interface PostCard {
  cardId: string;
  card?: {
    id: string;
    front: string;
    back: string;
    createdAt: string;
  };
  order: number;
}

export interface PostCategory {
  categoryId: string | null;  // null表示未分区
  category?: {
    id: string;
    name: string;
    color: string;
    description?: string;
    _count?: {
      conversations: number;
      cards: number;
    };
  };
  order: number;
}

export interface PostComment {
  id: string;
  content: string;
  user: Pick<User, 'id' | 'name' | 'avatar'>;
  parentId?: string;
  replies?: PostComment[];
  createdAt: string;
  updatedAt: string;
}

export interface Fork {
  id: string;
  sourceType: 'note' | 'card' | 'category';
  sourceId: string;
  targetId: string;
  sourcePostId?: string;
  sourcePost?: {
    id: string;
    title: string;
  };
  createdAt: string;
}
