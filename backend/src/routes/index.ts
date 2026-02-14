import { Router } from 'express';
import passport from 'passport';
import { authenticate, optionalAuth } from '../middlewares/auth.js';
import { adminAuth } from '../middlewares/adminAuth.js';
import { validate } from '../middlewares/validate.js';

// Controllers
import * as authController from '../controllers/authController.js';
import * as wechatAuthController from '../controllers/wechatAuthController.js';
import * as categoryController from '../controllers/categoryController.js';
import * as conversationController from '../controllers/conversationController.js';
import * as cardController from '../controllers/cardController.js';
import * as folderController from '../controllers/folderController.js';
import * as shareController from '../controllers/shareController.js';
import * as postController from '../controllers/postController.js';
import * as forkController from '../controllers/forkController.js';
import * as aiController from '../controllers/aiController.js';
import * as searchController from '../controllers/searchController.js';
import * as syncController from '../controllers/syncController.js';
import * as noteController from '../controllers/noteController.js';
import * as settingsController from '../controllers/settingsController.js';
import * as documentController from '../controllers/documentController.js';
import * as adminController from '../controllers/adminController.js';

const router = Router();

// ============================================================
// Auth Routes
// ============================================================

router.post(
  '/auth/register',
  validate(authController.registerValidation),
  authController.register
);

router.post(
  '/auth/login',
  validate(authController.loginValidation),
  authController.login
);

router.get('/auth/me', authenticate, authController.getMe);
router.put('/auth/me', authenticate, authController.updateProfile);
router.post('/auth/refresh', authenticate, authController.refreshToken);
router.get('/auth/api-status', authenticate, authController.getApiStatus);
router.post('/auth/switch-api', authenticate, authController.requestApiSwitch);

// OAuth routes
router.get(
  '/auth/github',
  passport.authenticate('github', { scope: ['user:email'] })
);

router.get(
  '/auth/github/callback',
  passport.authenticate('github', { session: false, failureRedirect: '/auth/error' }),
  authController.oauthCallback
);

router.get(
  '/auth/google',
  passport.authenticate('google', { scope: ['profile', 'email'] })
);

router.get(
  '/auth/google/callback',
  passport.authenticate('google', { session: false, failureRedirect: '/auth/error' }),
  authController.oauthCallback
);

// ============================================================
// WeChat Mini Program Auth Routes
// ============================================================

// 微信小程序登录
router.post(
  '/auth/wechat',
  validate(wechatAuthController.wechatLoginValidation),
  wechatAuthController.wechatLogin
);

// 绑定微信到已有账号
router.post(
  '/auth/bindWechat',
  authenticate,
  validate(wechatAuthController.bindWechatValidation),
  wechatAuthController.bindWechat
);

// 解绑微信账号
router.post('/auth/unbindWechat', authenticate, wechatAuthController.unbindWechat);

// 检查微信配置状态
router.get('/auth/wechat/status', wechatAuthController.getWechatStatus);

// ============================================================
// Category Routes
// ============================================================

router.get('/categories', authenticate, categoryController.getCategories);
router.get('/categories/:id', authenticate, categoryController.getCategory);

router.post(
  '/categories',
  authenticate,
  validate(categoryController.createCategoryValidation),
  categoryController.createCategory
);

router.post(
  '/categories/sync',
  authenticate,
  validate(categoryController.syncCategoryValidation),
  categoryController.syncCategory
);

router.put(
  '/categories/:id',
  authenticate,
  validate(categoryController.updateCategoryValidation),
  categoryController.updateCategory
);

router.delete('/categories/:id', authenticate, categoryController.deleteCategory);

// ============================================================
// Conversation Routes
// ============================================================

router.get('/conversations', authenticate, conversationController.getConversations);
router.get('/conversations/download', authenticate, conversationController.downloadConversations);
router.get('/conversations/:id', authenticate, conversationController.getConversation);

router.post(
  '/conversations',
  authenticate,
  validate(conversationController.createConversationValidation),
  conversationController.createConversation
);

router.post('/conversations/sync', authenticate, conversationController.syncConversations);

router.put(
  '/conversations/:id',
  authenticate,
  validate(conversationController.updateConversationValidation),
  conversationController.updateConversation
);

router.delete('/conversations/:id', authenticate, conversationController.deleteConversation);

// Conversation editing routes (for mindmap preparation)
router.patch('/conversations/:id/meaningful', authenticate, conversationController.setMeaningful);
router.put('/conversations/:id/annotation', authenticate, conversationController.setAnnotation);
router.put('/conversations/:id/messages/:messageId', authenticate, conversationController.updateMessage);
router.delete('/conversations/:id/messages/:messageId', authenticate, conversationController.deleteMessage);
router.patch('/conversations/:id/messages/:messageId/excluded', authenticate, conversationController.setMessageExcluded);

// ============================================================
// Knowledge Card Routes
// ============================================================

router.get('/cards', authenticate, cardController.getCards);
router.get('/cards/due', authenticate, cardController.getDueCards);
router.get('/cards/stats', authenticate, cardController.getReviewStats);
router.get('/cards/category/:categoryId', authenticate, cardController.getCardsByCategory);
router.get('/cards/note/:noteId', authenticate, cardController.getCardsByNote);
router.get('/cards/:id', authenticate, cardController.getCard);

router.post(
  '/cards',
  authenticate,
  validate(cardController.createCardValidation),
  cardController.createCard
);

router.post(
  '/cards/batch',
  authenticate,
  validate(cardController.batchSaveValidation),
  cardController.batchSave
);

router.post('/cards/generate', authenticate, cardController.generateCards);

router.post(
  '/cards/:id/review',
  authenticate,
  validate(cardController.reviewCardValidation),
  cardController.reviewCard
);

router.put('/cards/:id', authenticate, cardController.updateCard);
router.delete('/cards/:id', authenticate, cardController.deleteCard);

// ============================================================
// Card Folder Routes
// ============================================================

router.get(
  '/folders',
  authenticate,
  validate(folderController.getFoldersValidation),
  folderController.getFolders
);

router.get('/folders/:id', authenticate, folderController.getFolder);

router.post(
  '/folders',
  authenticate,
  validate(folderController.createFolderValidation),
  folderController.createFolder
);

router.put('/folders/reorder', authenticate, folderController.reorderFolders);

router.put(
  '/folders/:id',
  authenticate,
  validate(folderController.updateFolderValidation),
  folderController.updateFolder
);

router.delete('/folders/:id', authenticate, folderController.deleteFolder);

router.post(
  '/folders/:id/cards',
  authenticate,
  validate(folderController.moveCardsValidation),
  folderController.moveCardsToFolder
);

// ============================================================
// Share & Community Routes
// ============================================================

router.get('/shares', optionalAuth, shareController.getPublicShares);
router.get('/shares/my', authenticate, shareController.getMyShares);
router.get('/shares/favorites', authenticate, shareController.getMyFavorites);
router.get('/shares/:id', optionalAuth, shareController.getShare);

router.post(
  '/shares',
  authenticate,
  validate(shareController.createShareValidation),
  shareController.createShare
);

router.put('/shares/:id', authenticate, shareController.updateShare);
router.delete('/shares/:id', authenticate, shareController.deleteShare);

router.post('/shares/:id/like', authenticate, shareController.toggleLike);
router.post('/shares/:id/favorite', authenticate, shareController.toggleFavorite);

router.post(
  '/shares/:id/comments',
  authenticate,
  validate(shareController.createCommentValidation),
  shareController.addComment
);

router.delete('/shares/:shareId/comments/:commentId', authenticate, shareController.deleteComment);

// ============================================================
// Community Posts Routes
// ============================================================

router.get('/posts', optionalAuth, postController.getPosts);
router.get('/posts/my', authenticate, postController.getMyPosts);
router.get('/posts/favorites', authenticate, postController.getMyFavorites);
router.get('/posts/tags/popular', postController.getPopularTags);
router.get('/posts/:id', optionalAuth, postController.getPost);

router.post(
  '/posts',
  authenticate,
  validate(postController.createPostValidation),
  postController.createPost
);

router.post(
  '/posts/suggest-title',
  authenticate,
  validate(postController.suggestTitleValidation),
  postController.suggestTitle
);

router.put(
  '/posts/:id',
  authenticate,
  validate(postController.updatePostValidation),
  postController.updatePost
);

router.delete('/posts/:id', authenticate, postController.deletePost);

router.post('/posts/:id/like', authenticate, postController.toggleLike);
router.post('/posts/:id/favorite', authenticate, postController.toggleFavorite);

router.post('/posts/:id/comments', authenticate, postController.addComment);
router.delete('/posts/:postId/comments/:commentId', authenticate, postController.deleteComment);

// Fork routes
router.post('/posts/:postId/fork', authenticate, forkController.batchFork);
router.post('/posts/:postId/fork/note/:noteId', authenticate, forkController.forkNote);
router.post('/posts/:postId/fork/card/:cardId', authenticate, forkController.forkCard);
router.post('/posts/:postId/fork/category/:categoryId', authenticate, forkController.forkCategory);
router.get('/forks', authenticate, forkController.getMyForks);

// ============================================================
// AI Assistant Routes
// ============================================================

router.get('/ai/sessions', authenticate, aiController.getSessions);
router.get('/ai/sessions/category/:categoryId', authenticate, aiController.getSessionsByCategory);
router.get('/ai/sessions/:id', authenticate, aiController.getSessionMessages);

router.post(
  '/ai/sessions',
  authenticate,
  validate(aiController.createSessionValidation),
  aiController.createSession
);

router.post(
  '/ai/sessions/:id/chat',
  authenticate,
  validate(aiController.chatValidation),
  aiController.chat
);

router.post(
  '/ai/sessions/:id/chat/stream',
  authenticate,
  validate(aiController.chatValidation),
  aiController.chatStream
);

router.post('/ai/sessions/:id/clear', authenticate, aiController.clearSession);

router.patch('/ai/sessions/:id', authenticate, aiController.updateSession);

router.delete('/ai/sessions/:id', authenticate, aiController.deleteSession);

router.post(
  '/ai/ask',
  authenticate,
  validate(aiController.chatValidation),
  aiController.quickAsk
);

// ============================================================
// Search & Export Routes
// ============================================================

router.get(
  '/search',
  authenticate,
  validate(searchController.searchValidation),
  searchController.searchContent
);

router.get('/search/suggestions', authenticate, searchController.getSuggestions);

router.get('/export', authenticate, searchController.exportData);
router.get('/export/stats', authenticate, searchController.getStats);
router.get('/stats', authenticate, searchController.getUserStats);

// ============================================================
// Generated Notes Routes
// ============================================================

router.get(
  '/notes/generated',
  authenticate,
  validate(noteController.getGeneratedNotesValidation),
  noteController.getGeneratedNotes
);

router.get('/notes/generated/category/:categoryId', authenticate, noteController.getLatestNoteByCategory);
router.get('/notes/generated/:id', authenticate, noteController.getGeneratedNote);

router.post(
  '/notes/generated',
  authenticate,
  validate(noteController.createGeneratedNoteValidation),
  noteController.createGeneratedNote
);

router.post(
  '/notes/generate',
  authenticate,
  validate(noteController.generateNoteValidation),
  noteController.generateNote
);

router.post(
  '/notes/generate/stream',
  authenticate,
  validate(noteController.generateNoteValidation),
  noteController.generateNoteStreamController
);

router.put('/notes/generated/:id', authenticate, noteController.updateGeneratedNote);
router.delete('/notes/generated/:id', authenticate, noteController.deleteGeneratedNote);

// ============================================================
// Settings Routes
// ============================================================

router.get('/settings/ai', authenticate, settingsController.getAISettings);
router.get('/settings/ai/full', authenticate, settingsController.getFullAISettings);
router.put(
  '/settings/ai',
  authenticate,
  validate(settingsController.updateAISettingsValidation),
  settingsController.updateAISettings
);
router.post('/settings/ai/models', authenticate, settingsController.fetchModels);
router.delete('/settings/ai', authenticate, settingsController.deleteAISettings);

// ============================================================
// Sync Routes (for browser extension)
// ============================================================

router.get('/sync/status', authenticate, syncController.getSyncStatus);
router.get('/sync/full', authenticate, syncController.fullSync);
router.get('/sync/incremental', authenticate, syncController.incrementalSync);
router.post('/sync/conversation', authenticate, syncController.syncConversation);
router.post('/sync/conversations', authenticate, syncController.syncConversations);

// ============================================================
// Document Processing Routes
// ============================================================

router.post(
  '/document/upload',
  authenticate,
  documentController.upload.single('file'),
  validate(documentController.uploadValidation),
  documentController.uploadDocument
);

router.get(
  '/document/tasks',
  authenticate,
  validate(documentController.getTasksValidation),
  documentController.getTasks
);

router.get('/document/tasks/:id', authenticate, documentController.getTask);
router.get('/document/tasks/:id/file', authenticate, documentController.getDocumentFile);
router.get('/document/tasks/:id/stream', authenticate, documentController.streamTaskProgress);
router.post('/document/tasks/:id/cancel', authenticate, documentController.cancelTaskController);
router.post('/document/tasks/:id/retry', authenticate, documentController.retryTask);
router.delete('/document/tasks/:id', authenticate, documentController.deleteTask);

// ============================================================
// Admin Routes
// ============================================================

router.post(
  '/admin/login',
  validate(adminController.loginValidation),
  adminController.login
);

router.get('/admin/stats', adminAuth, adminController.getStats);
router.get('/admin/users', adminAuth, adminController.getUsers);
router.put('/admin/users/:id', adminAuth, adminController.updateUser);
router.delete('/admin/users/:id', adminAuth, adminController.deleteUser);
router.get('/admin/server', adminAuth, adminController.getServerStatus);

// Invite Code Management
router.post(
  '/admin/invite-codes',
  adminAuth,
  validate(adminController.createInviteCodeValidation),
  adminController.createInviteCode
);
router.get('/admin/invite-codes', adminAuth, adminController.getInviteCodes);
router.put('/admin/invite-codes/:id', adminAuth, adminController.updateInviteCode);
router.delete('/admin/invite-codes/:id', adminAuth, adminController.deleteInviteCode);

// API Key Pool Management
router.post(
  '/admin/api-keys',
  adminAuth,
  validate(adminController.createApiKeyValidation),
  adminController.createApiKey
);
router.get('/admin/api-keys', adminAuth, adminController.getApiKeys);
router.get('/admin/api-keys/providers', adminAuth, adminController.getApiKeyProviders);  // 获取厂商及模型列表
router.put('/admin/api-keys/:id', adminAuth, adminController.updateApiKey);
router.delete('/admin/api-keys/:id', adminAuth, adminController.deleteApiKey);
router.get('/admin/api-usage', adminAuth, adminController.getApiUsageStats);

// API Key Batch Import & Validation
router.post('/admin/api-keys/batch', adminAuth, adminController.batchImportApiKeys);
router.post('/admin/api-keys/validate', adminAuth, adminController.validateSingleApiKey);
router.post('/admin/api-keys/:id/revalidate', adminAuth, adminController.revalidateApiKey);
router.get('/admin/api-keys/:id/details', adminAuth, adminController.getApiKeyDetails);

// ============================================================
// Admin Data Management Routes
// ============================================================

// Data counts
router.get('/admin/data/counts', adminAuth, adminController.getDataCounts);
router.delete('/admin/data/batch', adminAuth, adminController.batchDeleteData);

// Conversations
router.get('/admin/data/conversations', adminAuth, adminController.getConversations);
router.get('/admin/data/conversations/:id', adminAuth, adminController.getConversationDetails);
router.put('/admin/data/conversations/:id', adminAuth, adminController.updateConversation);
router.delete('/admin/data/conversations/:id', adminAuth, adminController.deleteConversation);

// Messages
router.get('/admin/data/messages', adminAuth, adminController.getMessages);
router.put('/admin/data/messages/:id', adminAuth, adminController.updateMessage);
router.delete('/admin/data/messages/:id', adminAuth, adminController.deleteMessage);

// Knowledge Cards
router.get('/admin/data/cards', adminAuth, adminController.getCards);
router.get('/admin/data/cards/:id', adminAuth, adminController.getCardDetails);
router.put('/admin/data/cards/:id', adminAuth, adminController.updateCard);
router.delete('/admin/data/cards/:id', adminAuth, adminController.deleteCard);

// Generated Notes
router.get('/admin/data/generated-notes', adminAuth, adminController.getGeneratedNotes);
router.put('/admin/data/generated-notes/:id', adminAuth, adminController.updateGeneratedNote);
router.delete('/admin/data/generated-notes/:id', adminAuth, adminController.deleteGeneratedNote);

// Posts
router.get('/admin/data/posts', adminAuth, adminController.getPosts);
router.put('/admin/data/posts/:id', adminAuth, adminController.updatePost);
router.delete('/admin/data/posts/:id', adminAuth, adminController.deletePost);

// Document Tasks
router.get('/admin/data/document-tasks', adminAuth, adminController.getDocumentTasks);
router.delete('/admin/data/document-tasks/:id', adminAuth, adminController.deleteDocumentTask);

export default router;
