/**
 * Admin navigation. `roles` restricts an entry to users holding one of the roles
 * (the backend still enforces the matching permission on every route — the menu only hides).
 */
export type NavIcon =
  | 'dashboard'
  | 'users'
  | 'partners'
  | 'stays'
  | 'bookings'
  | 'payouts'
  | 'community'
  | 'media'
  | 'ai'
  | 'brand'
  | 'weather'
  | 'claims'
  | 'restaurants'
  | 'news'
  | 'featured'
  | 'itinerary'
  | 'destinations';

export interface NavItem {
  href: string;
  label: string;
  icon: NavIcon;
  title: string;
  subtitle: string;
  roles?: Array<'OWNER' | 'ADMIN'>;
}

export interface NavSection {
  label: string;
  items: NavItem[];
}

export const NAV: NavSection[] = [
  {
    label: 'Quản lý chung',
    items: [
      { href: '/', label: 'Tổng quan', icon: 'dashboard', title: 'Tổng quan', subtitle: 'Sức khỏe hệ thống và việc cần xử lý hôm nay' },
      { href: '/identity', label: 'Người dùng & phân quyền', icon: 'users', title: 'Người dùng & phân quyền', subtitle: 'Tài khoản, vai trò và trạng thái truy cập' },
    ],
  },
  {
    label: 'Kinh doanh',
    items: [
      { href: '/partners', label: 'Đối tác', icon: 'partners', title: 'Đối tác', subtitle: 'Đơn đăng ký đối tác và hồ sơ nhận quản lý cơ sở' },
      { href: '/listings', label: 'Cơ sở lưu trú', icon: 'stays', title: 'Cơ sở lưu trú', subtitle: 'Duyệt và giám sát khách sạn, homestay, villa của đối tác' },
      { href: '/restaurants', label: 'Nhà hàng & đặt bàn', icon: 'restaurants', title: 'Nhà hàng & đặt bàn', subtitle: 'Duyệt nhà hàng đối tác và theo dõi yêu cầu đặt bàn' },
      { href: '/claims', label: 'Hồ sơ nhận quản lý', icon: 'claims', title: 'Hồ sơ nhận quản lý', subtitle: 'Đối tác chứng minh quyền sở hữu địa điểm đã có trên VivuGo' },
      { href: '/bookings', label: 'Đặt phòng & thanh toán', icon: 'bookings', title: 'Đặt phòng & thanh toán', subtitle: 'Theo dõi đơn đặt phòng và đối soát giao dịch' },
      { href: '/payouts', label: 'Chi trả đối tác', icon: 'payouts', title: 'Chi trả đối tác', subtitle: 'Hoa hồng, yêu cầu nhận tiền và lịch sử chuyển khoản' },
    ],
  },
  {
    label: 'Nội dung & cộng đồng',
    items: [
      { href: '/community', label: 'Duyệt cộng đồng', icon: 'community', title: 'Duyệt cộng đồng', subtitle: 'Chuyến đi chia sẻ, đánh giá chỗ ở và phản hồi website' },
      { href: '/news', label: 'Tin tức & bài viết', icon: 'news', title: 'Tin tức & bài viết', subtitle: 'Duyệt bài của người dùng và đối tác, biên soạn tin VivuGo' },
      { href: '/featured', label: 'Gợi ý trang chủ', icon: 'featured', title: 'Gợi ý trang chủ', subtitle: 'Chọn và sắp xếp địa điểm hiển thị ở mục “Gợi ý nổi bật” của trang chủ' },
      { href: '/sample-itineraries', label: 'Lịch trình mẫu', icon: 'itinerary', title: 'Lịch trình mẫu', subtitle: 'Ghim, sắp xếp và ẩn các lịch trình công khai làm lịch trình mẫu' },
      { href: '/destinations', label: 'Điểm đến', icon: 'destinations', title: 'Điểm đến', subtitle: 'Thêm, sửa và ẩn các điểm đến trong danh mục' },
      { href: '/media', label: 'Duyệt ảnh', icon: 'media', title: 'Duyệt ảnh', subtitle: 'Ảnh do đối tác tải lên trước khi hiển thị công khai' },
    ],
  },
  {
    label: 'Hệ thống',
    items: [
      { href: '/personalization', label: 'Mô hình gợi ý', icon: 'ai', title: 'Mô hình gợi ý', subtitle: 'Theo dõi mô hình và tương tác', roles: ['OWNER'] },
      { href: '/ai-control', label: 'Trung tâm AI', icon: 'ai', title: 'Trung tâm AI', subtitle: 'Gắn mô hình, prompt và giới hạn cho từng tính năng AI', roles: ['OWNER'] },
      { href: '/settings', label: 'Thương hiệu & nội dung', icon: 'brand', title: 'Thương hiệu & nội dung', subtitle: 'Logo, thông tin liên hệ và nội dung hiển thị trên website' },
      { href: '/weather-settings', label: 'Thời tiết', icon: 'weather', title: 'Nhà cung cấp thời tiết', subtitle: 'Nguồn dự báo dùng cho lịch trình và cảnh báo' },
    ],
  },
];

export const ROLE_LABEL: Record<string, string> = {
  OWNER: 'Chủ hệ thống',
  ADMIN: 'Quản trị viên',
  PARTNER: 'Đối tác',
  USER: 'Người dùng',
};

export function canSee(item: NavItem, roles: string[]): boolean {
  return !item.roles || item.roles.some((role) => roles.includes(role));
}

export function findNav(pathname: string): NavItem | undefined {
  const all = NAV.flatMap((section) => section.items);
  return all.find((item) => item.href === pathname) ?? all.filter((item) => item.href !== '/' && pathname.startsWith(item.href)).sort((a, b) => b.href.length - a.href.length)[0];
}

export const WEB_URL = process.env.NEXT_PUBLIC_WEB_URL ?? 'http://localhost:3010';
