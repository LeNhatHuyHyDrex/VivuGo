import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../../../context/SessionContext';
import { useSiteSettings } from '../../../context/SiteSettingsContext';
import styles from './AIChatBox.module.scss';
import { 
  CalendarBlank,
  Clock,
  PaperPlaneTilt, 
  Robot, 
  X, 
  Minus, 
  Plus,
  ChatCircleDots,
  DotsThreeOutline,
  Star,
  Sparkle,
  SignIn
} from '@phosphor-icons/react';
import { motion, AnimatePresence } from 'framer-motion';
import { chatbotService } from '../../../services/chatbotService';
import { itineraryService, type GeneratedItinerary } from '../../../services/itineraryService';
import { type Hotel, type AdminItinerary, type ItineraryActivity } from '../../../services/adminService';
import { type HighlightItem } from '../../../services/highlightService';
import { getAttractionDetail, type Destination } from '../../../services/destinationService';

// Local Assets
import banhMiImg from '../../../assets/images/img/Bánh mì Phượng.jpg';
import comGaImg from '../../../assets/images/img/Cơm gà Bà Buội .jpg';
import caoLauImg from '../../../assets/images/img/Cao Lầu Thanh.jpg';

interface Message {
  id: string;
  text: string;
  sender: 'user' | 'ai';
  timestamp: Date;
  isItineraryList?: boolean;
  isLoginPrompt?: boolean;
  suggestions?: string[];
  hotels?: any[];
}

const WELCOME_MESSAGE: Message = {
  id: 'welcome',
  text: 'Xin chào! Tôi là VivuGo Assistant. Hãy chọn một lộ trình bên dưới để tôi tư vấn, hoặc yêu cầu bất cứ thông tin du lịch nào bạn cần nhé!',
  sender: 'ai',
  timestamp: new Date()
};

const QUICK_REPLIES = [
  { icon: '🗺️', text: 'Tối ưu lộ trình đã chọn', intent: 'optimize' },
  { icon: '🍽️', text: 'Gợi ý món ngon địa phương', intent: 'food' },
  { icon: '🏨', text: 'Tìm khách sạn gần đây', intent: 'hotel' },
  { icon: '🏛️', text: 'Địa điểm tham quan nổi bật', intent: 'place' },
];

interface AIChatBoxProps {
  itineraryId?: number;
}

interface FoodItem {
  name: string;
  desc: string;
  img: string;
}

// Helper to calculate distance in KM
const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const R = 6371; // Radius of the earth in km
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; // Distance in km
};

/** The assistant writes **bold** names; show them as bold instead of raw asterisks. */
const withBold = (text: string) =>
  text.split(/\*\*([^*\n]+)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part));

const TypewriterText: React.FC<{ text: string, speed?: number, onUpdate?: () => void }> = ({ text, speed = 8, onUpdate }) => {
  const [displayedText, setDisplayedText] = useState('');
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (index < text.length) {
      const timeout = setTimeout(() => {
        setDisplayedText(prev => prev + text[index]);
        setIndex(prev => prev + 1);
        if (onUpdate) onUpdate();
      }, speed);
      return () => clearTimeout(timeout);
    }
  }, [index, text, speed, onUpdate]);

  return (
    <span>
      {withBold(displayedText)}
      {index < text.length && <span className={styles.textCursor} />}
    </span>
  );
};

const AILogo: React.FC<{ size?: number; className?: string }> = ({ size = 28, className = "" }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
    <defs>
      <linearGradient id="aiLogoGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#33d7d1" />
        <stop offset="100%" stopColor="#0ea5e9" />
      </linearGradient>
      <filter id="aiGlow" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="1.5" result="blur" />
        <feComposite in="SourceGraphic" in2="blur" operator="over" />
      </filter>
    </defs>
    
    {/* Inner background shield */}
    <circle cx="16" cy="16" r="14" fill="#0f172a" fillOpacity="0.85" stroke="url(#aiLogoGrad)" strokeWidth="1.5" />
    
    {/* Neural network lines */}
    <path d="M8 16H24" stroke="url(#aiLogoGrad)" strokeWidth="0.75" strokeOpacity="0.35" strokeDasharray="2 2" />
    <path d="M16 8V24" stroke="url(#aiLogoGrad)" strokeWidth="0.75" strokeOpacity="0.35" strokeDasharray="2 2" />
    <path d="M10 10L22 22" stroke="url(#aiLogoGrad)" strokeWidth="0.75" strokeOpacity="0.35" strokeDasharray="2 2" />
    <path d="M22 10L10 22" stroke="url(#aiLogoGrad)" strokeWidth="0.75" strokeOpacity="0.35" strokeDasharray="2 2" />

    {/* Dynamic central AI sparkle */}
    <path 
      d="M16 8C16 12 12 16 8 16C12 16 16 20 16 24C16 20 20 16 24 16C20 16 16 12 16 8Z" 
      fill="url(#aiLogoGrad)" 
      filter="url(#aiGlow)" 
    />
    
    {/* Glowing network nodes */}
    <circle cx="16" cy="8" r="2" fill="#33d7d1" filter="url(#aiGlow)">
      <animate attributeName="r" values="1.5;2.5;1.5" dur="3s" repeatCount="indefinite" />
    </circle>
    <circle cx="16" cy="24" r="2" fill="#33d7d1" filter="url(#aiGlow)">
      <animate attributeName="r" values="2.5;1.5;2.5" dur="3s" repeatCount="indefinite" />
    </circle>
    <circle cx="8" cy="16" r="2" fill="#0ea5e9" filter="url(#aiGlow)">
      <animate attributeName="r" values="2;3;2" dur="3s" repeatCount="indefinite" />
    </circle>
    <circle cx="24" cy="16" r="2" fill="#0ea5e9" filter="url(#aiGlow)">
      <animate attributeName="r" values="3;2;3" dur="3s" repeatCount="indefinite" />
    </circle>
  </svg>
);

const AIChatBox: React.FC<AIChatBoxProps> = ({ itineraryId: propItineraryId }) => {
  const navigate = useNavigate();
  const { chatbotGreeting } = useSiteSettings();
  // Greeting text is managed in Admin → Trung tâm AI / Thương hiệu & nội dung.
  const WELCOME = useMemo<Message>(() => ({ ...WELCOME_MESSAGE, text: chatbotGreeting || WELCOME_MESSAGE.text }), [chatbotGreeting]);
  const [isOpen, setIsOpen] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [selectedItineraryId, setSelectedItineraryId] = useState<number | undefined>(propItineraryId);
  const [userAvatar, setUserAvatar] = useState<string>('');
  const [userName, setUserName] = useState<string>('');
  const messageAreaRef = useRef<HTMLDivElement>(null);
  const [userItineraries, setUserItineraries] = useState<GeneratedItinerary[]>([]);
  const [isInitAttempted, setIsInitAttempted] = useState(false);
  const [lastUserId, setLastUserId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>(() => [WELCOME]);
  useEffect(() => {
    setMessages((current) => (current.length === 1 && current[0].id === 'welcome' ? [WELCOME] : current));
  }, [WELCOME]);

  // Sync selectedItineraryId with props if it changes (e.g. navigating to different itinerary)
  useEffect(() => {
    if (propItineraryId && propItineraryId !== selectedItineraryId) {
      setSelectedItineraryId(propItineraryId);
      setSessionId(null);
      setIsInitAttempted(false);
      setMessages([WELCOME]);
    }
  }, [propItineraryId, selectedItineraryId]);
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(true);
  const [showSelectionForm, setShowSelectionForm] = useState(true);
  const [selectionMode, setSelectionMode] = useState<'actions' | 'itineraries' | 'hotels' | 'places' | 'foods' | 'map'>('actions');
  const [nearbyHotels, setNearbyHotels] = useState<any[]>([]);
  const [suggestedFoods, setSuggestedFoods] = useState<FoodItem[]>([]);
  const [suggestedPlaces, setSuggestedPlaces] = useState<Partial<Destination>[]>([]);
  const [isLoadingItineraries, setIsLoadingItineraries] = useState(false);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Phiên thật (Firebase/SessionContext) là nguồn duy nhất cho trạng thái đăng nhập.
  const { status: sessionStatus, user: sessionUser } = useSession();
  const isLoggedIn = sessionStatus === "authenticated" && !!sessionUser;
  const currentUserId = isLoggedIn ? String(sessionUser.id) : null;

  useEffect(() => {
    setUserName(isLoggedIn ? sessionUser?.fullName || "Người dùng" : "");
    setUserAvatar(isLoggedIn ? sessionUser?.avatarUrl || "" : "");

    // Đăng xuất hoặc đổi tài khoản thì đặt lại toàn bộ hội thoại
    if (sessionStatus === "loading") return;
    if (!isLoggedIn || (currentUserId !== lastUserId && lastUserId !== null)) {
      setSessionId(null);
      setIsInitAttempted(false);
      setMessages([WELCOME]);
      setShowSelectionForm(true);
      setShowSuggestions(true);
      setLastUserId(currentUserId);
    } else if (currentUserId && lastUserId === null) {
      setLastUserId(currentUserId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, sessionStatus, currentUserId]);

  const scrollToBottom = (force = false) => {
    const area = messageAreaRef.current;
    if (!area) return;

    // Check if the user is close to the bottom (within 120px)
    const isCloseToBottom = area.scrollHeight - area.scrollTop - area.clientHeight < 120;
    
    if (force || isCloseToBottom) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // Scroll to bottom whenever messages or typing status changes
  useEffect(() => {
    if (isOpen) {
      scrollToBottom(true);
    }
  }, [messages, isTyping, isOpen]);


  const handleNewChat = () => {
    setSessionId(null);
    setSelectedItineraryId(undefined);
    setMessages([WELCOME]);
    setShowSelectionForm(true);
    setShowSuggestions(true);
    setSelectionMode('actions');
    setIsInitAttempted(false);
    fetchAndShowItineraries();
  };

  // Init session only when chat is opened and no session exists
  useEffect(() => {
    if (isOpen && !sessionId && !isInitAttempted) {
      initSession();
    }
  }, [isOpen, sessionId, isInitAttempted]);

  // Listen for propItineraryId changes (e.g., when parent finishes loading itinerary data asynchronously)
  useEffect(() => {
    if (propItineraryId) {
      setSelectedItineraryId(propItineraryId);
      
      // If the chat is already open, trigger a fresh session initialization for this specific itinerary
      if (isOpen) {
        setIsInitAttempted(false);
        setSessionId(null);
      }
    }
  }, [propItineraryId, isOpen]);

  const initSession = () => {
    setIsInitAttempted(true);
    setSessionId(null);
    if (propItineraryId) {
      setSelectedItineraryId(propItineraryId);
      setShowSelectionForm(false);
      setShowSuggestions(true);
    } else {
      setSelectedItineraryId(undefined);
      setShowSelectionForm(true);
      setShowSuggestions(true);
      fetchAndShowItineraries();
    }
  };

  const handleTokenExpired = () => {
    setMessages(prev => [...prev, {
      id: 'token-expired-' + Date.now(),
      text: 'Phiên đăng nhập của bạn đã hết hạn để đảm bảo bảo mật. Vui lòng đăng nhập lại để tiếp tục trò chuyện nhé!',
      sender: 'ai',
      timestamp: new Date(),
      isLoginPrompt: true
    }]);
  };

  const fetchAndShowItineraries = async () => {
    try {
      setIsLoadingItineraries(true);
      if (!isLoggedIn || !sessionUser) return;

      const res = await itineraryService.getUserItineraries(sessionUser.id);
      if (res.data.status === 200 && res.data.data) {
        const itineraries = res.data.data;
        setUserItineraries(itineraries);
        setShowSelectionForm(true);
        
        if (itineraries.length > 0) {
          setMessages(prev => [...prev, {
            id: 'select-itinerary-' + Date.now(),
            text: 'Bạn đang cần tôi hỗ trợ lộ trình nào? Hãy chọn một trong các lộ trình đã lưu của bạn bên dưới nhé (hoặc bạn có thể trò chuyện trực tiếp với tôi về bất kỳ thông tin du lịch nào):',
            sender: 'ai',
            timestamp: new Date()
          }]);
        }
      }
    } catch (error) {
      console.error("Failed to fetch user itineraries:", error);
    } finally {
      setIsLoadingItineraries(false);
    }
  };

  const handleSelectItinerary = (itinerary: GeneratedItinerary) => {
    const rawId = itinerary.id || (itinerary as any).itineraryId;
    const id = typeof rawId === 'string' ? parseInt(rawId, 10) : rawId;
    
    if (!id) {
      console.error("[AIChatBox] Failed to resolve itinerary ID!");
      return;
    }

    setSelectedItineraryId(id);
    setShowSelectionForm(false);
    setShowSuggestions(true);
    setMessages(prev => [
      ...prev,
      {
        id: 'session-created-' + Date.now(),
        text: `Đã chọn lộ trình: "${itinerary.title}". Tôi đã sẵn sàng hỗ trợ bạn! Bạn muốn tôi tối ưu lại thời gian, gợi ý món ngon hay tìm thêm điểm tham quan cho lộ trình này?`,
        sender: 'ai',
        timestamp: new Date()
      }
    ]);
  };

  const handleSend = async (text?: string, itId?: number, intent: string = 'question', forcedSessionId?: number, hiddenContext?: string) => {
    const displayText = text || inputValue;
    const apiText = hiddenContext 
      ? `[HƯỚNG DẪN VIÊN DU LỊCH] Thông tin về ${displayText}: "${hiddenContext}". \n\nDựa trên thông tin trên và kiến thức chuyên sâu của bạn, hãy kể cho tôi nghe một câu chuyện lôi cuốn và chi tiết về địa danh này. Hãy đóng vai một hướng dẫn viên đang dẫn khách đi tham quan thực tế.` 
      : displayText;
    
    if (!displayText.trim()) return;

    // Clear input field if it was a manual send
    if (!text) setInputValue('');

    // Hide selection form once conversation starts
    setShowSelectionForm(false);

    // Enforce that the user must select an itinerary ONLY when they want to optimize the itinerary
    const isOptimizeIntent = displayText.includes('Tối ưu') || intent === 'optimize';
    if (isOptimizeIntent && !selectedItineraryId && !itId) {
      setSelectionMode('itineraries');
      setShowSelectionForm(true);
      fetchAndShowItineraries();
      
      // Preserve user typed text in the input box so they don't have to re-type
      if (!text) {
        setInputValue(displayText);
      }
      return;
    }

    let currentItId = itId || selectedItineraryId;
    const currentIntent = intent;

    const userMessage: Message = {
      id: Date.now().toString(),
      text: displayText,
      sender: 'user',
      timestamp: new Date()
    };

    if (!forcedSessionId) {
      setMessages(prev => [...prev, userMessage]);
      setShowSuggestions(false);
    }
    setIsTyping(true);

    // 1. Semantic Intent Detection
    const normalizedText = displayText.toLowerCase();
    let detectedIntent = intent;
    
    if (normalizedText.includes('đói') || normalizedText.includes('ăn') || normalizedText.includes('món') || normalizedText.includes('đặc sản')) {
      detectedIntent = 'food';
    } else if (normalizedText.includes('ngủ') || normalizedText.includes('khách sạn') || normalizedText.includes('ở đâu') || normalizedText.includes('chỗ ở')) {
      detectedIntent = 'hotel';
    } else if (normalizedText.includes('chơi') || normalizedText.includes('đi đâu') || normalizedText.includes('tham quan') || normalizedText.includes('đẹp')) {
      detectedIntent = 'place';
    } else if (normalizedText.includes('thời tiết') || normalizedText.includes('mưa') || normalizedText.includes('nắng')) {
      detectedIntent = 'weather';
    }

    try {
      if (!isLoggedIn) {
        setTimeout(() => {
          setMessages(prev => [...prev, {
            id: 'require-login-' + Date.now(),
            text: 'Bạn cần đăng nhập để tiếp tục trò chuyện với trợ lý AI nhé!',
            sender: 'ai',
            timestamp: new Date(),
            isLoginPrompt: true
          }]);
          setIsTyping(false);
        }, 800);
        return;
      }

      const currentSessionId = forcedSessionId || sessionId;

      // Canonical grounded chat first (POST /v1/ai/chat) — no sessions/RAG.
      try {
        const history = messages.slice(-6).map((m) => ({ role: m.sender === 'user' ? 'user' as const : 'assistant' as const, content: m.text }));
        const grounded = await chatbotService.aiChat(apiText, history);
        if (grounded?.reply) {
          setMessages((prev) => [...prev, { id: 'ai-' + Date.now(), text: grounded.reply, sender: 'ai', timestamp: new Date() }]);
          setIsTyping(false);
          return;
        }
      } catch (err) {
        console.warn("[AIChatBox] canonical /ai/chat failed:", err);
        setMessages((prev) => [...prev, {
          id: 'ai-error-' + Date.now(),
          text: 'Trợ lý AI hiện chưa phản hồi được. Bạn thử lại sau nhé.',
          sender: 'ai',
          timestamp: new Date()
        }]);
        setIsTyping(false);
        return;
      }

      // The grounded endpoint is the only supported chat contract.
      setIsTyping(false);
      return;

    } catch (error: unknown) {
      console.error("Failed to send message:", error);
      const err = error as { response?: { status?: number } };
      if (err.response?.status === 401) {
        handleTokenExpired();
      }
      setIsTyping(false);
    }
  };

  const renderMessageContent = (text: string, msgIndex: number, skipTypewriter: boolean = false) => {
    // Check if this is the latest message from AI to apply typewriter
    const isLatestAI = msgIndex === messages.length - 1;
    const shouldTypewrite = isLatestAI && !skipTypewriter;

    // Regex for [Ngày X HH:mm]
    const timePattern = /\[Ngày\s+(\d+)\s+(\d{1,2}:\d{2})\]/g;
    
    // Split by numbered list items 1. [Ngày
    const parts = text.split(/(\d+\.\s+\[Ngày)/g);
    
    if (parts.length < 2) {
      return shouldTypewrite ? (
        <TypewriterText text={text} onUpdate={scrollToBottom} />
      ) : (
        <span>{withBold(text)}</span>
      );
    }

    return (
      <div className={styles.richContent}>
        {parts.map((part, i) => {
          if (i % 2 === 1) return null;
          
          let content = part;
          if (i > 0) {
            content = Math.floor(i/2 + 1) + ". [Ngày" + part;
          }

          const hasPattern = timePattern.test(content);
          if (hasPattern) {
            timePattern.lastIndex = 0; 
            const match = timePattern.exec(content);
            const day = match?.[1];
            const time = match?.[2];
            
            const rest = content.replace(timePattern, '').trim();
            const [title, ...descParts] = rest.split(':');
            const description = descParts.join(':');

            return (
              <div key={i} className={styles.activityCard}>
                <div className={styles.cardHeader}>
                  <span className={styles.dayBadge}>
                    <CalendarBlank size={12} weight="bold" style={{ marginRight: '4px' }} /> Ngày {day}
                  </span>
                  <span className={styles.timeBadge}>
                    <Clock size={12} weight="bold" style={{ marginRight: '4px' }} /> {time}
                  </span>
                </div>
                <div className={styles.cardBody}>
                  <strong>{title.replace(/^\d+\.\s*/, '')}</strong>
                  <p>
                    {shouldTypewrite ? (
                      <TypewriterText text={description} onUpdate={scrollToBottom} />
                    ) : withBold(description)}
                  </p>
                </div>
              </div>
            );
          }
          return (
            <span key={i}>
              {shouldTypewrite ? (
                <TypewriterText text={content} onUpdate={scrollToBottom} />
              ) : withBold(content)}
            </span>
          );
        })}
      </div>
    );
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSend();
  };

  return (
    <div className={styles.chatWrapper} data-ai-chat>
      {/* Floating Button */}
      <AnimatePresence>
        {!isOpen && (
          <motion.button 
            initial={{ scale: 0, rotate: -45 }}
            animate={{ scale: 1, rotate: 0 }}
            exit={{ scale: 0, rotate: 45 }}
            className={styles.floatingBtn}
            onClick={() => setIsOpen(true)}
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
          >
            <AILogo size={32} />
            <span className={styles.badge}>AI</span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Chat Window */}
      <AnimatePresence>
        {isOpen && (
          <motion.div 
            initial={{ opacity: 0, y: 100, scale: 0.8, transformOrigin: 'bottom right' }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 50, scale: 0.9 }}
            className={styles.chatWindow}
          >
            <div className={styles.chatHeader}>
              <div className={styles.assistantInfo}>
                <div className={styles.avatar}>
                  <AILogo size={28} />
                </div>
                <div className={styles.infoText}>
                  <h3>VivuGo Assistant</h3>
                  <div className={styles.status}>Trực tuyến</div>
                </div>
              </div>
              <div className={styles.headerActions}>
                {isLoggedIn && (
                  <button 
                    onClick={handleNewChat}
                    title="Tư vấn lộ trình khác"
                    className={styles.newChatBtn}
                  >
                    <Plus size={18} weight="bold" />
                  </button>
                )}
                <button onClick={() => setIsOpen(false)} title="Thu nhỏ">
                  <Minus size={18} weight="bold" />
                </button>
                <button className={styles.closeBtn} onClick={() => setIsOpen(false)} title="Đóng">
                  <X size={18} weight="bold" />
                </button>
              </div>
            </div>

            <div className={styles.messageArea} ref={messageAreaRef}>
              <AnimatePresence initial={false}>
                {messages.map((msg, idx) => (
                  <motion.div 
                    key={idx}
                    initial={{ opacity: 0, x: msg.sender === 'user' ? 20 : -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    className={`${styles.messageRow} ${msg.sender === 'user' ? styles.userRow : styles.aiRow}`}
                  >
                    {msg.sender === 'ai' ? (
                      <div className={styles.msgAvatar}>
                        <AILogo size={22} />
                      </div>
                    ) : (
                      <>
                        <div className={styles.userAvatar}>
                          <img 
                            src={userAvatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(userName || 'User')}&background=0ea5e9&color=fff`} 
                            alt="User Avatar" 
                          />
                        </div>
                        <div className={styles.userLabel}>{userName || "Bạn"}</div>
                      </>
                    )}
                    <div className={styles.msgMainContent}>
                      <div className={styles.bubble}>
                        {renderMessageContent(msg.text, idx)}
                        
                        {msg.hotels && (
                          <div className={styles.hotelGrid}>
                            {msg.hotels.map((h, hi) => (
                              <div key={hi} className={styles.hotelCard}>
                                <div className={styles.hImage}>
                                  <img src={h.imageUrl || "https://images.unsplash.com/photo-1566073771259-6a8506099945?q=80&w=400"} alt={h.name} />
                                  <span className={styles.hDistance}>{h.distance.toFixed(1)} km</span>
                                </div>
                                <div className={styles.hContent}>
                                  <strong>{h.name}</strong>
                                  <p>{h.address || "Địa chỉ đang được cập nhật..."}</p>
                                  <button
                                    type="button"
                                    className={styles.viewHBtn}
                                    onClick={() => {
                                      if (h.slug) navigate(`/catalog/${encodeURIComponent(h.slug)}`);
                                      else navigate(`/stays?q=${encodeURIComponent(h.name || '')}`);
                                      setIsOpen(false);
                                    }}
                                  >
                                    Xem chi tiết
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {msg.isLoginPrompt && (
                          <div className={styles.loginPrompt}>
                            <button 
                              className={styles.loginBtn}
                              onClick={() => window.location.href = `/auth?next=${encodeURIComponent(window.location.pathname + window.location.search)}`}
                            >
                              <SignIn size={18} weight="bold" />
                              Đăng nhập ngay
                            </button>
                          </div>
                        )}

                        <span className={styles.time}>
                          {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>

                      {msg.sender === 'ai' && msg.suggestions && msg.suggestions.length > 0 && (
                        <div className={styles.suggestionChips}>
                          {msg.suggestions.map((s, si) => (
                            <button 
                              key={si} 
                              className={styles.chip}
                              onClick={() => handleSend(s)}
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </motion.div>
                ))}
                
                {showSelectionForm && (
                  <motion.div 
                    key="selection-form"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className={selectionMode === 'actions' ? styles.quickActionsWrapper : styles.selectionForm}
                  >
                    {selectionMode === 'hotels' ? (
                      <>
                        <div className={styles.formHeader}>
                          <h4>🏨 Khách sạn gần bạn</h4>
                          <button className={styles.backBtn} onClick={() => setShowSelectionForm(false)}>Đóng</button>
                        </div>
                        <div className={styles.formGrid}>
                          {nearbyHotels.map((h, hi) => (
                            <button 
                              key={hi} 
                              className={styles.formCard}
                              onClick={() => {
                                handleSend(`Tôi muốn đặt phòng tại ${h.name}`);
                                setShowSelectionForm(false);
                              }}
                            >
                              <div className={styles.cardImage}>
                                <img src={h.imageUrl || "https://images.unsplash.com/photo-1566073771259-6a8506099945?q=80&w=400"} alt={h.name} />
                              </div>
                              <div className={styles.cardContent}>
                                <strong>{h.name}</strong>
                                <div className={styles.cardMeta}>
                                  <span className={styles.price}>{h.price}</span>
                                  <span className={styles.rating}>
                                    <Star size={12} weight="fill" color="#f59e0b" />
                                    {h.rating}
                                    {h.reviews && parseInt(h.reviews, 10) > 0 && <span className={styles.revCount}>({h.reviews})</span>}
                                  </span>
                                  <span className={styles.dist}>{h.distance.toFixed(1)}km</span>
                                </div>
                              </div>
                            </button>
                          ))}
                        </div>
                      </>
                    ) : selectionMode === 'places' ? (
                      <>
                        <div className={styles.formHeader}>
                          <h4>📍 Địa điểm nổi bật</h4>
                          <button className={styles.backBtn} onClick={() => setShowSelectionForm(false)}>Đóng</button>
                        </div>
                        <div className={styles.formGrid}>
                          {suggestedPlaces.map((p, pi) => (
                            <button 
                              key={pi} 
                              className={styles.formCard}
                              onClick={async () => {
                                // Fetch full details to get the best description for AI context
                                try {
                                  const detailRes = await getAttractionDetail(p.id!);
                                  const fullDesc = detailRes.data.data?.description || p.description;
                                  handleSend(`Kể cho tôi về ${p.name}`, undefined, 'question', undefined, fullDesc);
                                } catch {
                                  handleSend(`Kể cho tôi về ${p.name}`, undefined, 'question', undefined, p.description);
                                }
                                setShowSelectionForm(false);
                              }}
                            >
                              <div className={styles.cardImage}>
                                <img src={p.heroImage} alt={p.name} />
                              </div>
                              <div className={styles.cardContent}>
                                <strong>{p.name}</strong>
                                <div className={styles.cardMeta}>
                                  <span className={styles.price}>{p.price}</span>
                                  <span className={styles.rating}>
                                    <Star size={12} weight="fill" color="#f59e0b" />
                                    {p.rating}
                                    {p.reviews && parseInt(p.reviews, 10) > 0 && <span className={styles.revCount}>({p.reviews})</span>}
                                  </span>
                                </div>
                              </div>
                            </button>
                          ))}
                        </div>
                      </>
                    ) : selectionMode === 'foods' ? (
                      <>
                        <div className={styles.formHeader}>
                          <h4>🍽️ Đặc sản địa phương</h4>
                          <button className={styles.backBtn} onClick={() => setShowSelectionForm(false)}>Đóng</button>
                        </div>
                        <div className={styles.formGrid}>
                          {suggestedFoods.map((f, fi) => (
                            <button 
                              key={fi} 
                              className={styles.formCard}
                              onClick={() => {
                                handleSend(`Cho tôi biết thêm về ${f.name}`, undefined, 'question', undefined, f.desc);
                                setShowSelectionForm(false);
                              }}
                            >
                              <div className={styles.cardImage}>
                                <img src={f.img} alt={f.name} />
                              </div>
                              <div className={styles.cardContent}>
                                <strong>{f.name}</strong>
                                <span>{f.desc}</span>
                              </div>
                            </button>
                          ))}
                        </div>
                      </>
                    ) : selectionMode === 'map' ? (
                      <>
                        <div className={styles.formHeader}>
                          <h4>🗺️ Bản đồ khu vực</h4>
                          <button className={styles.backBtn} onClick={() => setShowSelectionForm(false)}>Đóng</button>
                        </div>
                        <div className={styles.mapContainer}>
                          <iframe
                            width="100%"
                            height="100%"
                            style={{ border: 0 }}
                            loading="lazy"
                            allowFullScreen
                            src={`https://maps.google.com/maps?q=${encodeURIComponent(
                              userItineraries.find(it => it.id === selectedItineraryId)?.provinceName || "Da Nang"
                            )}&output=embed`}
                          ></iframe>
                          <div className={styles.mapOverlay}>
                            <span>Đang xem {userItineraries.find(it => it.id === selectedItineraryId)?.provinceName}</span>
                          </div>
                        </div>
                      </>
                    ) : selectionMode === 'itineraries' ? (
                      <>
                        <div className={styles.formHeader}>
                          <h4>📂 Lộ trình của bạn</h4>
                          <button className={styles.backBtn} onClick={() => setSelectionMode('actions')}>Quay lại</button>
                        </div>
                        <div className={styles.formGrid}>
                          {isLoadingItineraries ? (
                            [1, 2, 3].map(i => <div key={i} className={`${styles.formCard} ${styles.skeleton}`} style={{ height: '80px', opacity: 0.6 }} />)
                          ) : userItineraries.length > 0 ? (
                            [...userItineraries].sort((a, b) => (b.id || 0) - (a.id || 0)).map((it) => (
                              <button key={it.id} className={styles.formCard} onClick={() => handleSelectItinerary(it)}>
                                <div className={styles.cardImage}>
                                  <img 
                                    src={it.itineraryDays?.[0]?.activities?.find(a => a.imageUrl)?.imageUrl || it.hotels?.[0]?.imageUrl || "https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?q=80&w=800"} 
                                    alt={it.title} 
                                  />
                                </div>
                                <div className={styles.cardContent}>
                                  <strong>{it.title}</strong>
                                  <span>{it.provinceName} • {it.days} ngày</span>
                                </div>
                              </button>
                            ))
                          ) : (
                            <p className={styles.emptyMsg}>Bạn chưa có lộ trình nào được lưu.</p>
                          )}
                        </div>
                      </>
                    ) : (
                      <div className={styles.quickActionsGrid}>
                        {QUICK_REPLIES.map((reply, i) => (
                          <button 
                            key={i} 
                            className={styles.quickActionChip} 
                            onClick={() => handleSend(reply.text, undefined, reply.intent)}
                          >
                            {reply.text}
                          </button>
                        ))}
                      </div>
                    )}
                  </motion.div>
                )}
                
                {isTyping && (
                  <motion.div 
                    key="typing-indicator"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`${styles.messageRow} ${styles.aiRow} ${styles.typingRow}`}
                  >
                    <div className={styles.msgAvatar}>
                      <AILogo size={22} />
                    </div>
                    <div className={`${styles.bubble} ${styles.typing}`}>
                      <span></span>
                      <span></span>
                      <span></span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              <div ref={messagesEndRef} />
            </div>

            <div className={styles.footer}>
              <div className={styles.inputArea}>
                <input 
                  type="text" 
                  placeholder="Hỏi trợ lý VivuGo..."
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyPress={handleKeyPress}
                />
                <button 
                  className={styles.sendBtn} 
                  onClick={() => handleSend()}
                  disabled={!inputValue.trim() || isTyping}
                >
                  <PaperPlaneTilt size={26} weight="fill" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default AIChatBox;
