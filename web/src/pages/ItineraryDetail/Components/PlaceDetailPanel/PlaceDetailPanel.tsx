import React, { useState } from 'react';
import styles from './PlaceDetailPanel.module.scss';
import { 
  X, 
  MapPin, 
  Clock, 
  Star, 
  Bookmark, 
  ShareNetwork,
  NavigationArrow,
  Info,
  Sparkle,
  ImageSquare,
  Waveform,
  CircleNotch,
  Hourglass,
  Camera,
  Lightbulb,
  Buildings,
  Compass,
  Coins,
  ChatCircleText,
  MapTrifold,
  Plus
} from '@phosphor-icons/react';
import { type RoutePoint } from '../../types';
import { fetchReviewsByTarget, fetchNearbyServicesByTarget, type AdminReview, type AdminNearbyService } from '../../../../services/adminService';
import { addFavorite, getFavorites, removeFavorite } from '../../../../services/profileService';
import { toast } from 'react-toastify';
import { shareLink } from '../../../../utils/share';

interface Props {
  pointId: string | null;
  points: RoutePoint[];
  onClose: () => void;
  onOpenNavigation: (lat: number, lng: number, name: string) => void;
  userLocation: { lat: number, lng: number } | null;
  isSidebarCollapsed?: boolean;
  onAddNearby?: (place: any) => void;
}

type TabType = 'info' | 'reviews' | 'nearby';

const PlaceDetailPanel: React.FC<Props> = ({ pointId, points, onClose, onOpenNavigation, userLocation, isSidebarCollapsed, onAddNearby }) => {
  const point = points.find(p => p.id === pointId) || null;
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isDescExpanded, setIsDescExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<TabType>('info');
  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [nearbyServices, setNearbyServices] = useState<AdminNearbyService[]>([]);
  const [isLoadingReviews, setIsLoadingReviews] = useState(false);
  const [isLoadingNearby, setIsLoadingNearby] = useState(false);

  const [dynamicTips, setDynamicTips] = useState<string[]>([]);
  const [dynamicImages, setDynamicImages] = useState<string[]>([]);
  const [dynamicDesc, setDynamicDesc] = useState<string>("");
  const [isLoadingEnhancements, setIsLoadingEnhancements] = useState(false);
  const [isFavorite, setIsFavorite] = useState(false);
  const [isFavoriteLoading, setIsFavoriteLoading] = useState(false);

  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  const favoriteRefOf = (target: RoutePoint | null) => {
    if (!target) return null;
    const rawId = (target as any).entityId;
    if (typeof rawId !== 'string' || !UUID_RE.test(rawId)) return null;
    const entityType = target.type === 'hotel' ? 'ACCOMMODATION' : target.type === 'restaurant' ? 'RESTAURANT' : 'PLACE';
    return { entityType, entityId: rawId };
  };

  React.useEffect(() => {
    let cancelled = false;
    const ref = favoriteRefOf(point);
    if (!ref || !pointId) {
      setIsFavorite(false);
      return;
    }
    getFavorites()
      .then((res) => {
        if (cancelled) return;
        const list = res.data?.data ?? [];
        setIsFavorite(list.some((item) => item.entityType === ref.entityType && item.entityId === ref.entityId));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pointId]);

  const handleToggleBookmark = async () => {
    if (isFavoriteLoading || !point) return;
    const ref = favoriteRefOf(point);
    if (!ref) {
      toast.warning(`Địa điểm "${point.name}" chưa có mã catalog để lưu vào yêu thích.`);
      return;
    }
    setIsFavoriteLoading(true);
    try {
      if (!isFavorite) {
        await addFavorite(ref);
        toast.success(`Đã thêm ${point.name} vào mục yêu thích!`);
      } else {
        await removeFavorite(ref.entityType, ref.entityId);
        toast.info(`Đã xóa ${point.name} khỏi mục yêu thích.`);
      }
      setIsFavorite(!isFavorite);
    } catch {
      toast.error('Không thể thực hiện thao tác này. Vui lòng thử lại sau!');
    } finally {
      setIsFavoriteLoading(false);
    }
  };

  // Fetch AI Dynamic Enhancements (Tips & realistic Images from Wikipedia & Unsplash themed catalogs)
  React.useEffect(() => {
    const fetchEnhancements = async () => {
      if (!point) return;
      setIsLoadingEnhancements(true);
      setDynamicTips([]);
      setDynamicImages([]);
      setDynamicDesc("");

      const name = point.name;
      const type = point.type;

      // Only show what we can source: an encyclopedia article whose title really names this
      // place. Never invent descriptions, tips or stock photos for a business.
      let themedImages: string[] = [];
      let fallbackDesc = "";
      if (type !== "restaurant" && type !== "hotel") {
        try {
          const wikiUrl = `https://vi.wikipedia.org/w/api.php?action=query&prop=pageimages|extracts&format=json&piprop=thumbnail&pithumbsize=600&exintro&explaintext&generator=search&gsrsearch=${encodeURIComponent(name)}&gsrlimit=1&origin=*`;
          const res = await fetch(wikiUrl);
          if (res.ok) {
            const wikiData = await res.json();
            const page = Object.values(wikiData.query?.pages ?? {})[0] as
              | { title?: string; extract?: string; thumbnail?: { source?: string } }
              | undefined;
            const title = page?.title?.toLocaleLowerCase("vi-VN") ?? "";
            const wanted = name.toLocaleLowerCase("vi-VN");
            if (page && title && (wanted.includes(title) || title.includes(wanted))) {
              if (page.thumbnail?.source) themedImages = [page.thumbnail.source];
              if (page.extract && page.extract.length > 50) fallbackDesc = page.extract;
            }
          }
        } catch (err) {
          console.error("Wikipedia lookup failed:", err);
        }
      }

      setDynamicTips([]);
      setDynamicImages(themedImages);
      setDynamicDesc(fallbackDesc);
      setIsLoadingEnhancements(false);
    };

    fetchEnhancements();
  }, [pointId, point]);

  // Reset tab when point changes
  React.useEffect(() => {
    setActiveTab('info');
  }, [pointId]);

  // Fetch reviews and nearby services
  React.useEffect(() => {
    const fetchData = async () => {
      if (!point || !point.entityId) return;

      const entityId = Number(point.entityId);
      const type = point.type === 'hotel' ? 'hotel' : point.type === 'restaurant' ? 'restaurant' : 'attraction';

      setIsLoadingReviews(true);
      setIsLoadingNearby(true);

      try {
        const [reviewsRes, nearbyRes] = await Promise.all([
          fetchReviewsByTarget(type, entityId),
          fetchNearbyServicesByTarget(type, entityId)
        ]);
        setReviews(reviewsRes.data.data?.content || []);
        setNearbyServices(nearbyRes.data.data || []);
      } catch (err) {
        console.error("Error fetching detail data:", err);
      } finally {
        setIsLoadingReviews(false);
        setIsLoadingNearby(false);
      }
    };

    fetchData();
  }, [point]);

  // Pre-load voices for better reliability
  React.useEffect(() => {
    const loadVoices = () => {
      window.speechSynthesis.getVoices();
    };
    loadVoices();
    if (window.speechSynthesis.onvoiceschanged !== undefined) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
  }, []);

  const handleTTS = () => {
    if (!point?.description) return;
    
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    const utterance = new SpeechSynthesisUtterance(point.description);
    
    // 1. Refresh voices
    const voices = window.speechSynthesis.getVoices();
    
    // 2. Find Vietnamese voice with more flexible matching
    // Some systems use 'vi-VN', some 'vi_VN', some just 'vi'
    // Some names have 'Vietnamese', 'Tiếng Việt', 'An', 'Linh'
    const viVoice = voices.find(v => 
      v.lang.toLowerCase().replace('_', '-').startsWith('vi') || 
      v.name.toLowerCase().includes('vietnamese') ||
      v.name.toLowerCase().includes('tiếng việt')
    );

    if (viVoice) {
      utterance.voice = viVoice;
      utterance.lang = viVoice.lang;
    } else {
      // Fallback to standard code if no specific voice found
      utterance.lang = 'vi-VN';
    }
    
    utterance.rate = 0.9;
    utterance.pitch = 1;
    utterance.volume = 1;
    
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = (e) => {
      console.error('TTS Error:', e);
      setIsSpeaking(false);
    };
    
    // Cancel any ongoing speech before starting new
    window.speechSynthesis.cancel();
    
    // Small timeout to ensure cancel finishes in some browsers
    setTimeout(() => {
      window.speechSynthesis.speak(utterance);
    }, 50);
  };

  const calculateDistance = () => {
    if (!userLocation || !point) return null;
    const R = 6371; // Earth radius in km
    const dLat = (point.lat - userLocation.lat) * Math.PI / 180;
    const dLon = (point.lng - userLocation.lng) * Math.PI / 180;
    const a = 
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(userLocation.lat * Math.PI / 180) * Math.cos(point.lat * Math.PI / 180) * 
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    const d = R * c;
    return d.toFixed(1);
  };

  const distance = calculateDistance();

  const handleOpenNavigation = () => {
    if (!point) return;
    onOpenNavigation(point.lat, point.lng, point.name);
  };

  const renderDescription = (text: string) => {
    if (!text) return null;
    const isLong = text.length > 250;
    const displayedText = (isLong && !isDescExpanded) ? text.slice(0, 250) + '...' : text;

    return (
      <div className={styles.descriptionWrapper}>
        <p className={`${styles.mainDesc} ${isLong && !isDescExpanded ? styles.truncated : ''}`}>
          {displayedText}
        </p>
        {isLong && (
          <button 
            className={styles.readMoreBtn} 
            onClick={() => setIsDescExpanded(!isDescExpanded)}
          >
            {isDescExpanded ? 'Thu gọn' : 'Xem thêm'}
          </button>
        )}
      </div>
    );
  };

  if (!pointId || !point) return null;

  return (
    <div className={`${styles.panelContainer} ${pointId ? styles.isOpen : ''} ${isSidebarCollapsed ? styles.collapsedSidebar : ''}`}>

      <div className={styles.contentScroll}>
        <div className={styles.heroSection}>
          <div className={styles.heroImageWrapper}>
            {(point.imageUrl || (dynamicImages.length > 0 && dynamicImages[0])) ? (
              <div className={styles.imageBg} style={{ backgroundImage: `url(${point.imageUrl || dynamicImages[0]})` }}>
                <div className={styles.imageOverlay}></div>
              </div>
            ) : (
              <div className={styles.placeholderBg}>
                <div className={styles.meshGradient}></div>
                <div className={styles.placeholderContent}>
                  <MapPin size={48} weight="duotone" />
                  <span>Đang tải hình ảnh...</span>
                </div>
              </div>
            )}
          </div>
          
          <div className={styles.floatingHeader}>
            <button type="button" className={styles.circleBtn} onClick={onClose}>
              <X size={20} weight="bold" />
            </button>
            <div className={styles.headerRight}>
              <button
                type="button"
                className={styles.circleBtn}
                onClick={() => void handleToggleBookmark()}
                disabled={isFavoriteLoading}
                aria-label={isFavorite ? 'Bỏ lưu địa điểm này' : 'Lưu địa điểm này vào yêu thích'}
                title={isFavorite ? 'Bỏ lưu' : 'Lưu yêu thích'}
              >
                <Bookmark size={20} weight={isFavorite ? 'fill' : 'bold'} />
              </button>
              <button type="button" className={styles.circleBtn} aria-label="Chia sẻ" onClick={() => void shareLink(point?.name ?? "VivuGo")}><ShareNetwork size={20} weight="bold" /></button>
            </div>
          </div>

          <div className={styles.heroContent}>
            <div className={styles.badgeRow}>
              <span className={styles.categoryBadge}>{point.type.toUpperCase()}</span>
              {distance && (
                <div className={styles.distanceBadge}>
                  <NavigationArrow size={12} weight="fill" />
                  {distance} km
                </div>
              )}
            </div>
            <h2 className={styles.title}>{point.name}</h2>
            <div className={styles.ratingBox}>
              <div className={styles.ratingChip}>
                <div className={styles.stars}>
                  <Star size={18} weight="fill" color="#FFD700" />
                  <span className={styles.ratingVal}>{point.rating || '4.8'}</span>
                </div>
                <span className={styles.reviewCount}>({point.reviewCount || '1,280'} đánh giá)</span>
              </div>
            </div>
          </div>
        </div>

        <div className={styles.panelBody}>
          <div className={styles.quickMetrics}>
            {point.estimatedCost !== undefined && point.estimatedCost >= 0 && (
              <div className={styles.metricCard}>
                <div className={`${styles.iconBox} ${styles.emerald}`}>
                  <Coins size={22} weight="duotone" />
                </div>
                <div className={styles.metricInfo}>
                  <span className={styles.label}>Ngân sách</span>
                  <span className={styles.value}>
                    {point.estimatedCost === 0 ? 'Miễn phí' : `${point.estimatedCost.toLocaleString()}₫`}
                  </span>
                </div>
              </div>
            )}
            <div className={styles.metricCard}>
              <div className={`${styles.iconBox} ${styles.blue}`}>
                <Clock size={22} weight="duotone" />
              </div>
              <div className={styles.metricInfo}>
                <span className={styles.label}>Thời gian</span>
                <span className={styles.value}>{point.time}{point.endTime ? ` - ${point.endTime}` : ''}</span>
              </div>
            </div>
            {point.durationMinutes && (
              <div className={styles.metricCard}>
                <div className={`${styles.iconBox} ${styles.purple}`}>
                  <Hourglass size={22} weight="duotone" />
                </div>
                <div className={styles.metricInfo}>
                  <span className={styles.label}>Thời lượng</span>
                  <span className={styles.value}>
                    {point.durationMinutes >= 60 
                      ? `${Math.floor(point.durationMinutes / 60)}h${point.durationMinutes % 60 > 0 ? ` ${point.durationMinutes % 60}m` : ''}`
                      : `${point.durationMinutes} phút`}
                  </span>
                </div>
              </div>
            )}
            <div className={styles.metricCard}>
              <div className={`${styles.iconBox} ${styles.orange}`}>
                <MapPin size={22} weight="duotone" />
              </div>
              <div className={styles.metricInfo}>
                <span className={styles.label}>Vị trí</span>
                <span className={styles.value}>{point.address || 'Đang cập nhật...'}</span>
              </div>
            </div>
          </div>

          <div className={styles.actionRow}>
            <button className={styles.mainAction} onClick={handleOpenNavigation}>
              <NavigationArrow size={22} weight="fill" />
              <span>Chỉ đường</span>
            </button>
            <button className={`${styles.aiAction} ${isSpeaking ? styles.pulse : ''}`} onClick={handleTTS}>
              {isSpeaking ? <Waveform size={22} weight="bold" /> : <Sparkle size={22} weight="fill" />}
              <span>{isSpeaking ? 'Đang đọc...' : 'Nghe AI mô tả'}</span>
            </button>
          </div>

          <div className={styles.detailsContainer}>
            <div className={styles.tabHeader}>
              <button 
                className={activeTab === 'info' ? styles.tabActive : styles.tabItem}
                onClick={() => setActiveTab('info')}
              >
                <Info size={18} weight={activeTab === 'info' ? "fill" : "bold"} />
                Giới thiệu
              </button>
              <button 
                className={activeTab === 'reviews' ? styles.tabActive : styles.tabItem}
                onClick={() => setActiveTab('reviews')}
              >
                <ChatCircleText size={18} weight={activeTab === 'reviews' ? "fill" : "bold"} />
                Đánh giá
              </button>
              <button 
                className={activeTab === 'nearby' ? styles.tabActive : styles.tabItem}
                onClick={() => setActiveTab('nearby')}
              >
                <MapTrifold size={18} weight={activeTab === 'nearby' ? "fill" : "bold"} />
                Dịch vụ lân cận
              </button>
            </div>
            
            <div className={styles.tabContent}>
              {activeTab === 'info' && (
                <>
                  <div className={styles.descriptionCard}>
                    {renderDescription(point.description || dynamicDesc)}
                    {!point.description && !dynamicDesc && (
                      <div className={styles.emptyState}>
                        <CircleNotch className={styles.spin} size={32} />
                        <p>AI đang tổng hợp dữ liệu...</p>
                      </div>
                    )}
                  </div>

                  {(point.tips || dynamicTips.length > 0) && (
                    <div className={styles.aiInsightCard}>
                      <div className={styles.insightHeader}>
                        <div className={styles.sparkleIcon}><Sparkle size={20} weight="fill" /></div>
                        <span>Lời khuyên từ VivuGo AI</span>
                      </div>
                      <div className={styles.insightContent}>
                        {((Array.isArray(point.tips) && point.tips.length > 0 && !point.tips[0].includes("Chỗ nghỉ chân")) || (typeof point.tips === 'string' && !point.tips.includes("Chỗ nghỉ chân"))) ? (
                          <ul className={styles.tipList}>
                            {(Array.isArray(point.tips) ? point.tips : [point.tips]).map((tip, idx) => {
                              const icons = [
                                <Buildings size={18} weight="duotone" />,
                                <Camera size={18} weight="duotone" />,
                                <Lightbulb size={18} weight="duotone" />,
                                <Compass size={18} weight="duotone" />
                              ];
                              return (
                                <li key={idx}>
                                  <div className={styles.tipIcon}>{icons[idx % icons.length]}</div>
                                  <span>{tip}</span>
                                </li>
                              );
                            })}
                          </ul>
                        ) : dynamicTips.length > 0 ? (
                          <ul className={styles.tipList}>
                            {dynamicTips.map((tip, idx) => {
                              const icons = [
                                <Buildings size={18} weight="duotone" />,
                                <Camera size={18} weight="duotone" />,
                                <Lightbulb size={18} weight="duotone" />,
                                <Compass size={18} weight="duotone" />
                              ];
                              return (
                                <li key={idx}>
                                  <div className={styles.tipIcon}>{icons[idx % icons.length]}</div>
                                  <span>{tip}</span>
                                </li>
                              );
                            })}
                          </ul>
                        ) : (
                          <p>{point.tips || "Đang tổng hợp lời khuyên từ AI..."}</p>
                        )}
                      </div>
                    </div>
                  )}

                  <div className={styles.gallerySection}>
                    <div className={styles.sectionHeader}>
                      <ImageSquare size={20} weight="bold" />
                      <span>Hình ảnh thực tế</span>
                    </div>
                    {(point.galleryImages && point.galleryImages.length > 0) ? (
                      <div className={styles.galleryGrid}>
                        {point.galleryImages.map((img, idx) => (
                          <div 
                            key={idx} 
                            className={styles.galleryItem}
                            style={{ backgroundImage: `url(${img})` }}
                            onClick={() => window.open(img, '_blank')}
                          >
                            <div className={styles.galleryOverlay}>
                              <NavigationArrow size={24} weight="fill" />
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (dynamicImages && dynamicImages.length > 0) ? (
                      <div className={styles.galleryGrid}>
                        {dynamicImages.map((img, idx) => (
                          <div 
                            key={idx} 
                            className={styles.galleryItem}
                            style={{ backgroundImage: `url(${img})` }}
                            onClick={() => window.open(img, '_blank')}
                          >
                            <div className={styles.galleryOverlay}>
                              <NavigationArrow size={24} weight="fill" />
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className={styles.emptyGallery}>
                        {isLoadingEnhancements ? (
                          <>
                            <CircleNotch className={styles.spin} size={40} />
                            <span>Đang tìm kiếm hình ảnh thực tế...</span>
                          </>
                        ) : (
                          <>
                            <ImageSquare size={40} weight="duotone" />
                            <span>Chưa có hình ảnh nào</span>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}

              {activeTab === 'reviews' && (
                <div className={styles.reviewsList}>
                  {isLoadingReviews ? (
                    <div className={styles.loadingBox}>
                      <CircleNotch className={styles.spin} size={24} />
                      <span>Đang tải đánh giá...</span>
                    </div>
                  ) : reviews.length > 0 ? (
                    reviews.map((rev) => (
                      <div key={rev.id} className={styles.reviewItem}>
                        <div className={styles.reviewHeader}>
                          <img src={rev.userImage || "https://ui-avatars.com/api/?name=" + rev.userName} alt={rev.userName} />
                          <div className={styles.reviewUser}>
                            <span className={styles.name}>{rev.userName}</span>
                            <div className={styles.stars}>
                              {[...Array(5)].map((_, i) => (
                                <Star key={i} size={12} weight="fill" color={i < rev.rating ? "#FFD700" : "#e2e8f0"} />
                              ))}
                              <span className={styles.date}>{new Date(rev.createdAt).toLocaleDateString('vi-VN')}</span>
                            </div>
                          </div>
                        </div>
                        <p className={styles.comment}>{rev.comment}</p>
                        {rev.images && rev.images.length > 0 && (
                          <div className={styles.reviewImages}>
                            {rev.images.map((img, i) => (
                              <img key={i} src={img} alt="review" onClick={() => window.open(img, '_blank')} />
                            ))}
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className={styles.emptyReviews}>
                      <ChatCircleText size={48} weight="duotone" />
                      <p>Chưa có đánh giá nào cho địa điểm này</p>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'nearby' && (
                <div className={styles.nearbyServices}>
                  {isLoadingNearby ? (
                    <div className={styles.loadingBox}>
                      <CircleNotch className={styles.spin} size={24} />
                      <span>Đang tìm dịch vụ lân cận...</span>
                    </div>
                  ) : nearbyServices.length > 0 ? (
                    <div className={styles.servicesGrid}>
                      {nearbyServices.map((svc) => (
                        <div key={svc.id} className={styles.serviceItem}>
                          <div className={styles.svcImageContainer}>
                            {svc.imageUrl ? (
                              <img src={svc.imageUrl} alt={svc.serviceName} className={styles.svcImage} />
                            ) : (
                              <div className={styles.svcIconFallback}>
                                {svc.serviceType.toLowerCase().includes('atm') ? <Coins size={24} /> : 
                                 svc.serviceType.toLowerCase().includes('hospital') ? <Buildings size={24} /> :
                                 <MapPin size={24} />}
                              </div>
                            )}
                          </div>
                          <div className={styles.svcInfo}>
                            <div className={styles.svcHeader}>
                              <span className={styles.svcType}>{svc.serviceType}</span>
                              <span className={svc.status === 'ACTIVE' ? styles.statusActive : styles.statusClosed}>
                                {svc.status === 'ACTIVE' ? 'Đang mở' : 'Đóng cửa'}
                              </span>
                            </div>
                            <h4>{svc.serviceName.length > 20 && svc.serviceName.substring(0, svc.serviceName.length / 2) === svc.serviceName.substring(svc.serviceName.length / 2) 
                              ? svc.serviceName.substring(0, svc.serviceName.length / 2) 
                              : svc.serviceName}</h4>
                            <div className={styles.svcMeta}>
                              <span className={styles.distance}>
                                <MapPin size={14} weight="fill" color="#e11d48" />
                                {svc.distanceKm < 5 ? `${(svc.distanceKm * 1000).toFixed(0)} m` : `${svc.distanceKm.toFixed(0)} m`}
                              </span>
                              {svc.rating > 0 && (
                                <span className={styles.rating}>
                                  <Star size={14} weight="fill" color="#f59e0b" />
                                  {svc.rating}
                                </span>
                              )}
                            </div>
                            <p className={styles.svcAddress}>{svc.address}</p>
                            {onAddNearby && (
                              <button 
                                className={styles.svcAddBtn} 
                                onClick={(e) => { 
                                  e.stopPropagation(); 
                                  onAddNearby({
                                    id: svc.id,
                                    name: svc.serviceName,
                                    latitude: svc.latitude,
                                    longitude: svc.longitude,
                                    location: svc.location,
                                    addressDetailed: svc.address,
                                    imageUrl: svc.imageUrl,
                                    averagePrice: svc.averagePrice,
                                    rating: svc.rating,
                                    serviceType: svc.serviceType,
                                    description: svc.description || ""
                                  });
                                }}
                              >
                                <Plus size={14} weight="bold" /> Thêm
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className={styles.emptyNearby}>
                      <MapTrifold size={48} weight="duotone" />
                      <p>Không tìm thấy dịch vụ lân cận nào</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PlaceDetailPanel;
