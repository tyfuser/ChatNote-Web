import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  XMarkIcon,
  CheckIcon,
  ForwardIcon,
  PencilIcon,
  PlusIcon,
  BookOpenIcon,
  ChatBubbleLeftRightIcon,
  TagIcon,
  ArrowUturnLeftIcon,
} from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';

// Types
interface KnowledgeCard {
  title: string;
  content: string;
  tags: string[];
  conversationIds: string[];
  isCustom?: boolean;
}

interface Conversation {
  id: string;
  title: string;
  messages: Array<{
    role: string;
    content: string;
  }>;
}

interface CardReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  cards: KnowledgeCard[];
  conversations: Conversation[];
  onComplete: (selectedCards: KnowledgeCard[]) => void;
  categoryName?: string;
}

// Card content component (reusable for all positions)
function CardContent({
  card,
  isCenter,
  onEdit,
}: {
  card: KnowledgeCard;
  isCenter: boolean;
  onEdit?: () => void;
}) {
  return (
    <>
      <div className="h-full flex flex-col p-5 overflow-hidden">
        {/* Card Header */}
        <div className="flex items-start justify-between mb-3">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-1">
              {card.isCustom && (
                <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400">
                  自定义
                </span>
              )}
              <BookOpenIcon className="w-4 h-4 text-primary-500" />
            </div>
            <h3 className={`font-bold text-surface-900 dark:text-white ${isCenter ? 'text-lg' : 'text-base'} line-clamp-2`}>
              {card.title}
            </h3>
          </div>
          {isCenter && onEdit && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onEdit();
              }}
              className="p-1.5 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors"
              title="编辑卡片"
            >
              <PencilIcon className="w-4 h-4 text-surface-500" />
            </button>
          )}
        </div>

        {/* Card Content */}
        <div className="flex-1 overflow-y-auto">
          <p className={`text-surface-700 dark:text-surface-300 leading-relaxed whitespace-pre-wrap ${isCenter ? 'text-sm' : 'text-xs line-clamp-6'}`}>
            {card.content}
          </p>
        </div>

        {/* Tags - only show for center card */}
        {isCenter && card.tags && card.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-surface-200 dark:border-surface-700">
            <TagIcon className="w-3.5 h-3.5 text-surface-400" />
            {card.tags.slice(0, 4).map((tag, i) => (
              <span
                key={i}
                className="px-1.5 py-0.5 text-[10px] rounded-full bg-primary-50 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400"
              >
                #{tag}
              </span>
            ))}
            {card.tags.length > 4 && (
              <span className="text-[10px] text-surface-400">+{card.tags.length - 4}</span>
            )}
          </div>
        )}
      </div>
    </>
  );
}

// Related Conversations Panel Component (displayed on the right side)
function RelatedConversationsPanel({
  conversations,
}: {
  conversations: Conversation[];
}) {
  if (conversations.length === 0) return null;
  
  return (
    <div className="w-72 max-h-[420px] bg-white/95 dark:bg-surface-800/95 backdrop-blur-xl rounded-xl shadow-lg border border-surface-200/50 dark:border-surface-700/50 overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-2 px-4 py-3 border-b border-surface-100 dark:border-surface-700/50 bg-gradient-to-r from-primary-50 to-transparent dark:from-primary-900/20">
        <ChatBubbleLeftRightIcon className="w-4 h-4 text-primary-500" />
        <span className="text-xs font-medium text-surface-700 dark:text-surface-200">
          关联对话 ({conversations.length})
        </span>
      </div>
      
      {/* Conversations List */}
      <div className="p-3 overflow-y-auto max-h-[360px] space-y-2">
        {conversations.map((conv) => (
          <div 
            key={conv.id} 
            className="rounded-lg p-3 bg-surface-50 dark:bg-surface-700/50 hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors"
          >
            <p className="text-xs font-medium text-surface-800 dark:text-surface-100 mb-2 truncate">
              {conv.title}
            </p>
            <div className="space-y-1.5 max-h-[150px] overflow-y-auto">
              {conv.messages.slice(0, 4).map((msg, i) => (
                <div key={i} className={`rounded p-1.5 ${
                  msg.role === 'user' 
                    ? 'bg-blue-50 dark:bg-blue-900/20' 
                    : 'bg-green-50 dark:bg-green-900/20'
                }`}>
                  <span className={`text-[10px] font-medium ${
                    msg.role === 'user' 
                      ? 'text-blue-500' 
                      : 'text-green-500'
                  }`}>
                    {msg.role === 'user' ? '用户' : 'AI'}
                  </span>
                  <p className="text-[10px] text-surface-600 dark:text-surface-300 leading-relaxed line-clamp-3">
                    {msg.content}
                  </p>
                </div>
              ))}
              {conv.messages.length > 4 && (
                <p className="text-[10px] text-surface-400 text-center">
                  还有 {conv.messages.length - 4} 条消息...
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// 3D Rotating Carousel Component
function CardCarousel({
  cards,
  currentIndex,
  conversations,
  onEdit,
}: {
  cards: KnowledgeCard[];
  currentIndex: number;
  conversations: Conversation[];
  onEdit: () => void;
  direction: 'forward' | 'backward';
}) {
  // Get related conversations for current card
  const currentCard = cards[currentIndex];
  const relatedConversations = currentCard
    ? conversations.filter(c => currentCard.conversationIds.includes(c.id))
    : [];

  // Cards to render: prev, current, next (only 3 cards max)
  const visibleCards = [
    { card: cards[currentIndex - 1], offset: -1, index: currentIndex - 1 },
    { card: cards[currentIndex], offset: 0, index: currentIndex },
    { card: cards[currentIndex + 1], offset: 1, index: currentIndex + 1 },
  ].filter(item => item.card);

  // Card position styles based on offset
  const getCardStyle = (offset: number) => {
    if (offset === 0) {
      // Center card
      return {
        x: 0,
        rotateY: 0,
        scale: 1,
        zIndex: 10,
        opacity: 1,
      };
    }
    // Side cards
    return {
      x: offset * 180,
      rotateY: offset * -25,
      scale: 0.8,
      zIndex: 1,
      opacity: 0.6,
    };
  };

  return (
    <div className="flex items-center justify-center w-full h-full gap-6 px-4">
      {/* Card Carousel */}
      <div
        className="flex-1 flex items-center justify-center"
        style={{ 
          perspective: '1200px',
          perspectiveOrigin: 'center center',
        }}
      >
        <div 
          className="relative"
          style={{
            width: '360px',
            height: '400px',
            transformStyle: 'preserve-3d',
          }}
        >
          {visibleCards.map(({ card, offset, index }) => {
            const isCenter = offset === 0;
            const style = getCardStyle(offset);
            
            return (
              <motion.div
                key={index}
                animate={{
                  x: style.x,
                  rotateY: style.rotateY,
                  scale: style.scale,
                  opacity: style.opacity,
                }}
                transition={{
                  type: 'spring',
                  stiffness: 300,
                  damping: 30,
                }}
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: '50%',
                  width: '340px',
                  height: '380px',
                  marginLeft: '-170px',
                  marginTop: '-190px',
                  transformStyle: 'preserve-3d',
                  zIndex: style.zIndex,
                  filter: isCenter ? 'none' : 'blur(2px)',
                  pointerEvents: isCenter ? 'auto' : 'none',
                }}
                className={`rounded-2xl bg-white dark:bg-surface-800 shadow-2xl border-2 ${
                  isCenter 
                    ? 'border-primary-300 dark:border-primary-700' 
                    : 'border-surface-200 dark:border-surface-700'
                }`}
              >
                <CardContent
                  card={card}
                  isCenter={isCenter}
                  onEdit={isCenter ? onEdit : undefined}
                />
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Related Conversations Panel - always visible on the right when there are conversations */}
      {relatedConversations.length > 0 && (
        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 20 }}
          transition={{ type: 'spring', stiffness: 300, damping: 30 }}
          className="flex-shrink-0"
        >
          <RelatedConversationsPanel conversations={relatedConversations} />
        </motion.div>
      )}
    </div>
  );
}

// Edit Card Modal with left-right layout
function EditCardModal({
  card,
  relatedConversations,
  onSave,
  onClose,
}: {
  card: KnowledgeCard;
  relatedConversations: Conversation[];
  onSave: (card: KnowledgeCard) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(card.title);
  const [content, setContent] = useState(card.content);
  const [tagsText, setTagsText] = useState(card.tags.join(', '));

  const handleSave = () => {
    if (!title.trim() || !content.trim()) {
      toast.error('标题和内容不能为空');
      return;
    }
    onSave({
      ...card,
      title: title.trim(),
      content: content.trim(),
      tags: tagsText.split(',').map(t => t.trim()).filter(t => t),
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, opacity: 0, y: 10 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.95, opacity: 0, y: 10 }}
        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
        className="bg-white dark:bg-surface-800 rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden flex"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left Side - Edit Form */}
        <div className="flex-1 p-6 border-r border-surface-200 dark:border-surface-700">
          <h3 className="text-base font-bold mb-5 flex items-center gap-2">
            <PencilIcon className="w-4 h-4 text-primary-500" />
            编辑卡片
          </h3>
          
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium mb-1.5 text-surface-600 dark:text-surface-400">标题</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="input text-sm"
                placeholder="卡片标题"
              />
            </div>
            
            <div>
              <label className="block text-xs font-medium mb-1.5 text-surface-600 dark:text-surface-400">内容</label>
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                className="input min-h-[200px] resize-none text-sm leading-relaxed"
                placeholder="卡片内容"
              />
            </div>
            
            <div>
              <label className="block text-xs font-medium mb-1.5 text-surface-600 dark:text-surface-400">标签（用逗号分隔）</label>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                className="input text-sm"
                placeholder="标签1, 标签2"
              />
            </div>
          </div>
          
          <div className="flex justify-end gap-2 mt-6">
            <button onClick={onClose} className="btn-secondary text-sm py-2 px-4">
              取消
            </button>
            <button onClick={handleSave} className="btn-primary text-sm py-2 px-4">
              保存
            </button>
          </div>
        </div>

        {/* Right Side - Related Conversations */}
        <div className="w-96 bg-surface-50 dark:bg-surface-900 p-5 flex flex-col max-h-[520px]">
          <div className="flex items-center gap-2 mb-4">
            <ChatBubbleLeftRightIcon className="w-4 h-4 text-primary-500" />
            <h4 className="text-sm font-medium text-surface-700 dark:text-surface-200">
              关联对话 ({relatedConversations.length})
            </h4>
          </div>
          
          {relatedConversations.length > 0 ? (
            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {relatedConversations.map((conv) => (
                <div 
                  key={conv.id} 
                  className="rounded-xl p-4 bg-white dark:bg-surface-800 shadow-sm border border-surface-100 dark:border-surface-700"
                >
                  <p className="text-xs font-semibold text-surface-800 dark:text-surface-100 mb-3 pb-2 border-b border-surface-100 dark:border-surface-700">
                    {conv.title}
                  </p>
                  <div className="space-y-2.5 max-h-[300px] overflow-y-auto">
                    {conv.messages.map((msg, i) => (
                      <div key={i} className={`rounded-lg p-2.5 ${
                        msg.role === 'user' 
                          ? 'bg-blue-50 dark:bg-blue-900/20' 
                          : 'bg-green-50 dark:bg-green-900/20'
                      }`}>
                        <div className="flex items-center gap-1.5 mb-1">
                          <span className={`text-[10px] font-semibold ${
                            msg.role === 'user' 
                              ? 'text-blue-600 dark:text-blue-400' 
                              : 'text-green-600 dark:text-green-400'
                          }`}>
                            {msg.role === 'user' ? '用户' : 'AI'}
                          </span>
                        </div>
                        <p className="text-xs text-surface-700 dark:text-surface-300 leading-relaxed whitespace-pre-wrap break-words">
                          {msg.content}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center">
              <p className="text-xs text-surface-400 dark:text-surface-500">
                暂无关联对话
              </p>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

// Insert Custom Card Modal
function InsertCardModal({
  onInsert,
  onClose,
  availableConversationIds,
}: {
  onInsert: (card: KnowledgeCard) => void;
  onClose: () => void;
  availableConversationIds: string[];
}) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [tagsText, setTagsText] = useState('');

  const handleInsert = () => {
    if (!title.trim() || !content.trim()) {
      toast.error('标题和内容不能为空');
      return;
    }
    onInsert({
      title: title.trim(),
      content: content.trim(),
      tags: tagsText.split(',').map(t => t.trim()).filter(t => t),
      conversationIds: availableConversationIds,
      isCustom: true,
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        className="bg-white dark:bg-surface-800 rounded-2xl shadow-2xl w-full max-w-md p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-base font-bold mb-4 flex items-center gap-2">
          <PlusIcon className="w-4 h-4 text-green-500" />
          插入卡片
        </h3>
        
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium mb-1">标题</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="input text-sm"
              placeholder="卡片标题"
              autoFocus
            />
          </div>
          
          <div>
            <label className="block text-xs font-medium mb-1">内容</label>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="input min-h-[120px] resize-none text-sm"
              placeholder="卡片内容"
            />
          </div>
          
          <div>
            <label className="block text-xs font-medium mb-1">标签（用逗号分隔）</label>
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              className="input text-sm"
              placeholder="标签1, 标签2"
            />
          </div>
        </div>
        
        <div className="flex justify-end gap-2 mt-4">
          <button onClick={onClose} className="btn-secondary text-sm py-2 px-4">
            取消
          </button>
          <button onClick={handleInsert} className="btn-primary text-sm py-2 px-4">
            插入
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

// Main Modal Component
export default function CardReviewModal({
  isOpen,
  onClose,
  cards: initialCards,
  conversations,
  onComplete,
  categoryName,
}: CardReviewModalProps) {
  const [cards, setCards] = useState<KnowledgeCard[]>(initialCards);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [direction, setDirection] = useState<'forward' | 'backward'>('forward');
  const [selectedCards, setSelectedCards] = useState<KnowledgeCard[]>([]);
  const [decisions, setDecisions] = useState<Map<number, 'keep' | 'skip'>>(new Map());
  const [editingCard, setEditingCard] = useState<KnowledgeCard | null>(null);
  const [showInsertModal, setShowInsertModal] = useState(false);

  // Reset state when modal opens
  useEffect(() => {
    if (isOpen) {
      setCards(initialCards);
      setCurrentIndex(0);
      setDirection('forward');
      setSelectedCards([]);
      setDecisions(new Map());
    }
  }, [isOpen, initialCards]);

  const currentCard = cards[currentIndex];

  const handleSkip = () => {
    const newDecisions = new Map(decisions);
    newDecisions.set(currentIndex, 'skip');
    setDecisions(newDecisions);
    setSelectedCards(selectedCards.filter(c => c !== currentCard));
    
    if (currentIndex < cards.length - 1) {
      setDirection('forward');
      setCurrentIndex(currentIndex + 1);
    }
  };

  const handleKeep = () => {
    const newDecisions = new Map(decisions);
    newDecisions.set(currentIndex, 'keep');
    setDecisions(newDecisions);
    
    if (currentCard && !selectedCards.includes(currentCard)) {
      setSelectedCards([...selectedCards, currentCard]);
    }
    
    if (currentIndex < cards.length - 1) {
      setDirection('forward');
      setCurrentIndex(currentIndex + 1);
    }
  };

  const handleGoBack = () => {
    if (currentIndex > 0) {
      setDirection('backward');
      setCurrentIndex(currentIndex - 1);
    }
  };

  const handleEditSave = (updatedCard: KnowledgeCard) => {
    const newCards = [...cards];
    newCards[currentIndex] = updatedCard;
    setCards(newCards);
    setEditingCard(null);
  };

  const handleInsertCard = (newCard: KnowledgeCard) => {
    const newCards = [...cards];
    newCards.splice(currentIndex + 1, 0, newCard);
    setCards(newCards);
    setShowInsertModal(false);
    toast.success('卡片已插入');
  };

  const handleComplete = () => {
    onComplete(selectedCards);
  };

  const isLastCard = currentIndex >= cards.length - 1;
  const progress = cards.length > 0 ? ((currentIndex + 1) / cards.length) * 100 : 0;

  if (!isOpen) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
        className="bg-surface-50 dark:bg-surface-900 rounded-2xl shadow-2xl w-full max-w-5xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Compact Header */}
        <div className="flex items-center justify-between px-5 py-3 bg-white dark:bg-surface-800 border-b border-surface-200 dark:border-surface-700">
          <div className="flex items-center gap-3">
            <span className="text-sm font-medium text-surface-500">
              {categoryName && `${categoryName} · `}
              <span className="text-surface-900 dark:text-white">{currentIndex + 1}</span>
              <span className="text-surface-400">/{cards.length}</span>
            </span>
            <div className="w-32 h-1.5 bg-surface-200 dark:bg-surface-700 rounded-full overflow-hidden">
              <motion.div
                className="h-full bg-gradient-to-r from-primary-400 to-primary-500 rounded-full"
                initial={{ width: 0 }}
                animate={{ width: `${progress}%` }}
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-surface-500">
              已选 <span className="text-green-500 font-medium">{selectedCards.length}</span> 张
            </span>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Card Carousel Area */}
        <div className="relative h-[480px] overflow-hidden">
          {currentCard ? (
            <CardCarousel
              cards={cards}
              currentIndex={currentIndex}
              conversations={conversations}
              onEdit={() => setEditingCard(currentCard)}
              direction={direction}
            />
          ) : (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="absolute inset-0 flex flex-col items-center justify-center"
            >
              <div className="w-16 h-16 rounded-2xl bg-green-100 dark:bg-green-900/30 flex items-center justify-center mb-3">
                <CheckIcon className="w-8 h-8 text-green-600 dark:text-green-400" />
              </div>
              <h3 className="text-lg font-bold mb-1">审核完成！</h3>
              <p className="text-sm text-surface-500 mb-4">
                已选择 {selectedCards.length} 张卡片
              </p>
              <button onClick={handleComplete} className="btn-primary">
                保存卡片
              </button>
            </motion.div>
          )}
        </div>

        {/* Action Buttons */}
        {currentCard && (
          <div className="px-5 py-4 bg-white dark:bg-surface-800 border-t border-surface-200 dark:border-surface-700">
            <div className="flex items-center justify-center gap-3">
              {/* Back */}
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={handleGoBack}
                disabled={currentIndex === 0}
                className={`p-2.5 rounded-xl transition-colors ${
                  currentIndex === 0
                    ? 'bg-surface-100 dark:bg-surface-700 text-surface-400 cursor-not-allowed'
                    : 'bg-surface-100 dark:bg-surface-700 hover:bg-surface-200 dark:hover:bg-surface-600'
                }`}
                title="上一张"
              >
                <ArrowUturnLeftIcon className="w-5 h-5" />
              </motion.button>

              {/* Skip */}
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={handleSkip}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/30 transition-colors"
              >
                <ForwardIcon className="w-4 h-4 rotate-180" />
                <span className="text-sm font-medium">跳过</span>
              </motion.button>

              {/* Insert */}
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setShowInsertModal(true)}
                className="p-2.5 rounded-xl bg-surface-100 dark:bg-surface-700 hover:bg-surface-200 dark:hover:bg-surface-600 transition-colors"
                title="插入卡片"
              >
                <PlusIcon className="w-5 h-5" />
              </motion.button>

              {/* Keep */}
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={handleKeep}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400 hover:bg-green-100 dark:hover:bg-green-900/30 transition-colors"
              >
                <span className="text-sm font-medium">保留</span>
                <CheckIcon className="w-4 h-4" />
              </motion.button>

              {/* Complete on last card */}
              {isLastCard && (
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={handleComplete}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary-500 text-white hover:bg-primary-600 transition-colors ml-2"
                >
                  <span className="text-sm font-medium">完成</span>
                </motion.button>
              )}
            </div>

            {/* Progress Dots */}
            <div className="flex items-center justify-center gap-1 mt-3">
              {cards.slice(0, Math.min(cards.length, 15)).map((_, i) => {
                const decision = decisions.get(i);
                return (
                  <button
                    key={i}
                    onClick={() => {
                      setDirection(i > currentIndex ? 'forward' : 'backward');
                      setCurrentIndex(i);
                    }}
                    className={`w-2 h-2 rounded-full transition-all ${
                      i === currentIndex
                        ? 'bg-primary-500 scale-125'
                        : decision === 'keep'
                        ? 'bg-green-500'
                        : decision === 'skip'
                        ? 'bg-red-400'
                        : 'bg-surface-300 dark:bg-surface-600'
                    }`}
                  />
                );
              })}
              {cards.length > 15 && (
                <span className="text-[10px] text-surface-400 ml-1">+{cards.length - 15}</span>
              )}
            </div>
          </div>
        )}
      </motion.div>

      {/* Edit Modal */}
      <AnimatePresence>
        {editingCard && (
          <EditCardModal
            card={editingCard}
            relatedConversations={conversations.filter(c => editingCard.conversationIds.includes(c.id))}
            onSave={handleEditSave}
            onClose={() => setEditingCard(null)}
          />
        )}
      </AnimatePresence>

      {/* Insert Modal */}
      <AnimatePresence>
        {showInsertModal && (
          <InsertCardModal
            onInsert={handleInsertCard}
            onClose={() => setShowInsertModal(false)}
            availableConversationIds={currentCard?.conversationIds || []}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
}
