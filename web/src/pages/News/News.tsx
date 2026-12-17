import React, { useState, useEffect, useMemo } from "react";
import AOS from "aos";
import "aos/dist/aos.css";
import { CaretLeft, CaretRight, PencilSimpleLine } from "@phosphor-icons/react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import styles from "./News.module.scss";

import FeaturedPost from "./components/FeaturedPost/FeaturedPost";
import NewsCard from "./components/NewsCard/NewsCard";
import CategoryTabs from "./components/CategoryTabs/CategoryTabs";
import NewsSidebar from "./components/NewsSidebar/NewsSidebar";
import type { NewsAuthorType, NewsItem, NewsSort } from "./types";
import PostEditor from "./components/PostEditor/PostEditor";
import MyPosts from "./components/MyPosts/MyPosts";
import PressFeed from "./components/PressFeed/PressFeed";
import { useSiteSettings } from "../../context/SiteSettingsContext";
import { useSession } from "../../context/SessionContext";
import StatusState from "../../components/Ui/StatusState/StatusState";

import { getNewsList, getFeaturedNewsList, getMyNews } from "../../services/newsService";

const FEED_TABS: Array<{ key: string; label: string; sort: NewsSort; authorType?: NewsAuthorType }> = [
  { key: "recommended", label: "Đề xuất", sort: "recommended" },
  { key: "latest", label: "Mới nhất", sort: "latest" },
  { key: "community", label: "Từ cộng đồng", sort: "latest", authorType: "USER" },
  { key: "partner", label: "Từ đối tác", sort: "latest", authorType: "PARTNER" },
  { key: "editorial", label: "VivuGo biên soạn", sort: "latest", authorType: "EDITORIAL" },
];
const PRESS_TAB = { key: "press", label: "Tin báo chí" };



const News: React.FC = () => {
  const navigate = useNavigate();
  const { status: sessionStatus } = useSession();
  const loggedIn = sessionStatus === "authenticated";
  const { pressFeedEnabled } = useSiteSettings();
  const [feedTab, setFeedTab] = useState<string>(FEED_TABS[0].key);
  const isPress = feedTab === PRESS_TAB.key && pressFeedEnabled;
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<NewsItem | null>(null);
  const [myPosts, setMyPosts] = useState<NewsItem[]>([]);
  const [myPostsError, setMyPostsError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("Tất cả");
  const [currentPage, setCurrentPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("");
  const [newsData, setNewsData] = useState<NewsItem[]>([]);
  const [featuredNewsData, setFeaturedNewsData] = useState<NewsItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<boolean>(false);
  const ITEMS_PER_PAGE = 6;
  const categories = [
    "Tất cả",
    "Điểm đến",
    "Ẩm thực",
    "Mẹo du lịch",
    "Sự kiện",
  ];

  // Debounce search query
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
      setCurrentPage(1); // Reset page on search
    }, 500);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  useEffect(() => {
    AOS.init({
      duration: 1000,
      once: true,
      easing: "ease-out-quad",
    });

    const fetchFeaturedNews = async () => {
      try {
        const featuredRes = await getFeaturedNewsList();
        if (featuredRes.data?.data) {
          if ('content' in featuredRes.data.data) {
            setFeaturedNewsData(featuredRes.data.data.content as NewsItem[]);
          } else {
            setFeaturedNewsData(featuredRes.data.data as NewsItem[]);
          }
        }
      } catch (error) {
        console.error("Lỗi khi tải tin nổi bật:", error);
        setFeaturedNewsData([]);
      }
    };

    fetchFeaturedNews();
  }, []);

  useEffect(() => {
    if (isPress) return;
    const fetchNews = async () => {
      setIsLoading(true);
      setError(false);
      try {
        const feed = FEED_TABS.find((t) => t.key === feedTab) ?? FEED_TABS[0];
        const res = await getNewsList(0, 100, activeTab, debouncedSearchQuery, {
          sort: feed.sort,
          authorType: feed.authorType,
        });

        if (res.data?.data) {
          if ('content' in res.data.data) {
            setNewsData(res.data.data.content as NewsItem[]);
          } else {
            setNewsData(res.data.data as NewsItem[]);
          }
        }
      } catch (error) {
        console.error("Lỗi khi tải tin tức:", error);
        setError(true);
        setNewsData([]);
      } finally {
        setIsLoading(false);
      }
    };

    fetchNews();
  }, [activeTab, debouncedSearchQuery, feedTab, isPress]);

  const loadMine = () => {
    if (!loggedIn) {
      setMyPosts([]);
      setMyPostsError(null);
      return;
    }
    setMyPostsError(null);
    getMyNews()
      .then((posts) => {
        setMyPosts(posts);
        setMyPostsError(null);
      })
      .catch(() => {
        setMyPosts([]);
        setMyPostsError("Không thể tải danh sách bài viết của bạn. Vui lòng thử lại.");
      });
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(loadMine, [loggedIn]);

  const openEditor = (post: NewsItem | null) => {
    if (!loggedIn) {
      toast.info("Vui lòng đăng nhập để viết bài.");
      navigate("/auth", { state: { from: `${window.location.pathname}${window.location.search}` } });
      return;
    }
    setEditing(post);
    setEditorOpen(true);
  };

  const featured = useMemo(() => newsData.find((n) => n.isFeatured), [newsData]);
  
  const trendingNews = useMemo(() => 
    featuredNewsData.length > 0 ? featuredNewsData : newsData.slice(0, 5)
  , [featuredNewsData, newsData]);

  const filteredNews = useMemo(() => {
    return newsData.filter((n) => {
      // Backend already filters by category and search, so we only need to exclude featured if desired.
      // But if there is a search query, we might want to show all results including featured ones in the grid.
      if (debouncedSearchQuery) return true;
      return !n.isFeatured;
    });
  }, [newsData, debouncedSearchQuery]);

  const totalPages = Math.ceil(filteredNews.length / ITEMS_PER_PAGE);
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const displayedNews = filteredNews.slice(
    startIndex,
    startIndex + ITEMS_PER_PAGE,
  );

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    window.scrollTo({ top: 500, behavior: "smooth" });
  };

  const handleFeedChange = (label: string) => {
    if (label === PRESS_TAB.label) setFeedTab(PRESS_TAB.key);
    else setFeedTab(FEED_TABS.find((t) => t.label === label)?.key ?? FEED_TABS[0].key);
    setCurrentPage(1);
  };

  const handleTabChange = (cat: string) => {
    setActiveTab(cat);
    setCurrentPage(1);
  };

  return (
    <div className={styles.newsPage}>
      <header className={styles.pageHeader}>
        <div className={styles.container}>
          <h1 data-aos="fade-down" className={styles.mainTitle}>
            <span className={styles.newsText}>Tin tức</span>
            <span className={styles.accentText}>& Cảm hứng</span>
          </h1>
          <p data-aos="fade-up" data-aos-delay="200">
            Cập nhật những thông tin mới nhất và những câu chuyện thú vị về du
            lịch khắp thế giới.
          </p>
          <button type="button" className={styles.writeBtn} onClick={() => openEditor(null)}>
            <PencilSimpleLine size={20} weight="bold" /> Viết bài
          </button>
        </div>
      </header>

      {featured && feedTab === "recommended" && !isPress && (
        <div className={styles.featuredSection}>
          <div className={styles.container}>
            <FeaturedPost data={featured} />
          </div>
        </div>
      )}

      <div className={styles.contentSection}>
        <div className={styles.container}>
          {loggedIn && myPostsError ? (
            <div className={styles.statusWrapper}>
              <StatusState
                type="error"
                title="Không tải được bài viết của bạn"
                description={myPostsError}
                onRetry={loadMine}
              />
            </div>
          ) : (
            loggedIn && <MyPosts posts={myPosts} onEdit={(p) => openEditor(p)} />
          )}
          <CategoryTabs
            categories={[...FEED_TABS.map((t) => t.label), ...(pressFeedEnabled ? [PRESS_TAB.label] : [])]}
            activeCategory={isPress ? PRESS_TAB.label : FEED_TABS.find((t) => t.key === feedTab)?.label ?? ""}
            onCategoryChange={handleFeedChange}
          />
          {isPress ? (
            <PressFeed />
          ) : (
            <CategoryTabs
              categories={categories}
              activeCategory={activeTab}
              onCategoryChange={handleTabChange}
            />
          )}

          <div className={styles.layoutWrapper} style={isPress ? { display: "none" } : undefined}>
            <main className={styles.mainGrid}>
              <div className={styles.grid}>
                {isLoading ? (
                  <div className={styles.loadingState}>
                    <p>Đang tải tin tức...</p>
                  </div>
                ) : error ? (
                  <div className={styles.statusWrapper}>
                    <StatusState 
                      type="error" 
                      title="Lỗi tải tin tức" 
                      onRetry={() => window.location.reload()}
                    />
                  </div>
                ) : displayedNews.length > 0 ? (
                  displayedNews.map((item, index) => (
                    <div
                      key={item.id}
                      data-aos="fade-up"
                      data-aos-delay={index * 100}
                    >
                      <NewsCard item={item} />
                    </div>
                  ))
                ) : (
                  <div className={styles.statusWrapper}>
                    <StatusState 
                      type="empty" 
                      title="Không tìm thấy tin tức" 
                      description="Hãy thử từ khóa khác hoặc quay lại sau nhé!"
                    />
                  </div>
                )}
              </div>

              {totalPages > 1 && (
                <div className={styles.paginationContainer} data-aos="fade-up">
                  <button
                    className={styles.pageNavBtn}
                    onClick={() => handlePageChange(Math.max(1, currentPage - 1))}
                    disabled={currentPage === 1}
                  >
                    <CaretLeft size={18} weight="bold" /> Trước
                  </button>

                  <div className={styles.pageNumbers}>
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map(
                      (page) => (
                        <button
                          key={page}
                          className={`${styles.pageBtn} ${
                            currentPage === page ? styles.activePage : ""
                          }`}
                          onClick={() => handlePageChange(page)}
                        >
                          {page}
                        </button>
                      ),
                    )}
                  </div>

                  <button
                    className={styles.pageNavBtn}
                    onClick={() =>
                      handlePageChange(Math.min(totalPages, currentPage + 1))
                    }
                    disabled={currentPage === totalPages}
                  >
                    Sau <CaretRight size={18} weight="bold" />
                  </button>
                </div>
              )}
            </main>

            <NewsSidebar 
              trendingNews={trendingNews}
              categories={categories}
              activeCategory={activeTab}
              onCategoryChange={handleTabChange}
              onSearch={setSearchQuery}
            />
          </div>
        </div>
      </div>


      {editorOpen && (
        <PostEditor
          initial={editing}
          onClose={() => setEditorOpen(false)}
          onSaved={() => {
            setEditorOpen(false);
            loadMine();
          }}
        />
      )}
    </div>
  );
};

export default News;
