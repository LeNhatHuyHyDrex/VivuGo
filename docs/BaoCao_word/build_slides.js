// Slide bảo vệ DACN2 – VivuGo (20 slide). Chạy: python make_slide_assets.py && node build_slides.js
// Cần pptxgenjs (NODE_PATH trỏ tới node_modules có pptxgenjs) và skill pptx/apply_theme.js (APPLY_THEME).
const path = require("path");
const fs = require("fs");
const pptxgen = require("pptxgenjs");
const HERE = __dirname;
const ASSET = (n) => path.join(HERE, "slides_assets", "theme", n + ".png");
const SHOT = (n) => path.join(HERE, "slides_assets", `shot${n}.png`);
const RT = JSON.parse(fs.readFileSync(path.join(HERE, "diagrams_v2/realtest/realtest.json"), "utf8"));
const PL = JSON.parse(fs.readFileSync(path.join(HERE, "diagrams_v2/realtest/planner2.json"), "utf8")).data;

const THEME = {
  name: "VivuGo Sky",
  headFontFace: "Cambria",
  bodyFontFace: "Calibri",
  colors: {
    dk1: "1F2A44", lt1: "FFFFFF", dk2: "1C2D55", lt2: "E9EFF9",
    accent1: "34528F", accent2: "EF8B1C", accent3: "C06A0A", accent4: "6F94CD", accent5: "2E7D5B", accent6: "5F6C86",
    hlink: "34528F", folHlink: "6F94CD",
  },
};
const H = THEME.colors;
const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
pres.title = "VivuGo – Đồ án chuyên ngành 2";
pres.author = "Nhóm VivuGo";
const C = pres.SchemeColor;
const NAVY = C.text2, WHITE = C.background1, BLUE = C.accent1, ORANGE = C.accent2, EYEBROW = C.accent3, SKY = C.accent4, MUTED = C.accent6, PALE = C.background2;
const CYCLE = [BLUE, ORANGE, NAVY, SKY];
const PEACH = "FEF3E2", SOFT = "F4F7FC";

pres.defineSlideMaster({
  title: "CONTENT",
  background: { path: ASSET("bg_content") },
  objects: [
    { image: { path: ASSET("logo"), x: 11.8, y: 0.34, w: 0.94, h: 0.573 } },
    { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.66, w: 11.0, h: 0.62, fontSize: 28, bold: true, color: C.text2, valign: "middle", align: "left", margin: 0 }, text: "" } },
    { text: { text: "VivuGo  ·  Đồ án chuyên ngành 2", options: { x: 0.6, y: 6.99, w: 6, h: 0.26, fontSize: 10, color: C.accent6, margin: 0 } } },
  ],
  slideNumber: { x: 12.15, y: 6.97, w: 0.6, h: 0.3, fontSize: 12, bold: true, color: H.accent1, fontFace: THEME.headFontFace, align: "right" },
});
pres.defineSlideMaster({
  title: "COVER",
  background: { path: ASSET("bg_cover") },
  objects: [{ placeholder: { options: { name: "title", type: "title", x: 0.6, y: 2.2, w: 6.2, h: 0.95, fontSize: 60, bold: true, color: C.text2, valign: "middle", align: "left", margin: 0 }, text: "" } }],
});
pres.defineSlideMaster({
  title: "END",
  background: { path: ASSET("bg_end") },
  objects: [{ placeholder: { options: { name: "title", type: "title", x: 0.6, y: 2.12, w: 12.13, h: 0.8, fontSize: 38, bold: true, color: C.text2, valign: "middle", align: "center", margin: 0 }, text: "" } }],
});

// ---------------------------------------------------------------- hàm dựng
const txt = (s, text, o) => s.addText(text, Object.assign({ isTextBox: true, fontSize: 14, color: C.text1, valign: "top", align: "left", margin: 0 }, o));
const mid = (s, text, o) => txt(s, text, Object.assign({ valign: "middle" }, o));
const shadow = () => ({ type: "outer", color: "1C2D55", opacity: 0.1, blur: 8, offset: 2.5, angle: 90 });
const card = (s, x, y, w, h, fill = WHITE, shade = true) =>
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, Object.assign({ x, y, w, h, rectRadius: 0.07, fill: { color: fill }, line: { type: "none" }, objectName: "card" }, shade ? { shadow: shadow() } : {}));
const icon = (s, name, x, y, d, color = BLUE) => {
  s.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color }, line: { type: "none" } });
  s.addImage({ path: ASSET("i_" + name), x: x + d * 0.23, y: y + d * 0.23, w: d * 0.54, h: d * 0.54, altText: name });
};
const num = (s, k, x, y, color, d = 0.52) => {
  card(s, x, y, d, d, color, false);
  mid(s, String(k), { x, y, w: d, h: d, fontSize: 16, bold: true, color: WHITE, align: "center", fontFace: THEME.headFontFace });
};
const serif = (s, text, o) => txt(s, text, Object.assign({ fontSize: 17, bold: true, color: NAVY, fontFace: THEME.headFontFace }, o));
// danh sách biểu tượng bên phải: [icon, tiêu đề, mô tả]
const side = (s, items, x, y, w, step = 1.22) => items.forEach(([ic, h, b], i) => {
  const yy = y + i * step;
  icon(s, ic, x, yy + 0.06, 0.58, CYCLE[i % 4]);
  txt(s, h, { x: x + 0.8, y: yy + 0.04, w: w - 0.8, h: 0.3, fontSize: 15, bold: true, color: NAVY });
  txt(s, b, { x: x + 0.8, y: yy + 0.38, w: w - 0.8, h: step - 0.42, fontSize: 12.5, color: MUTED });
});
// chữ giữa hai dấu ** được in đậm
const rich = (t) => t.split("**").map((p, i) => ({ text: p, options: i % 2 ? { bold: true } : {} })).filter((r) => r.text);
const bullets = (s, items, x, y, w, step = 0.62, size = 14) => items.forEach((t, i) => {
  s.addShape(pres.shapes.OVAL, { x, y: y + i * step + 0.095, w: 0.07, h: 0.07, fill: { color: ORANGE }, line: { type: "none" } });
  txt(s, rich(t), { x: x + 0.22, y: y + i * step, w: w - 0.22, h: step - 0.04, fontSize: size });
});
const strip = (s, ic, text, y = 5.98, warm = false, x = 0.6, w = 12.13, h = 0.74) => {
  card(s, x, y, w, h, warm ? PEACH : PALE, false);
  icon(s, ic, x + 0.2, y + (h - 0.46) / 2, 0.46, warm ? ORANGE : BLUE);
  mid(s, rich(text), { x: x + 0.86, y, w: w - 1.0, h, fontSize: 13.5 });
};
const stat = (s, x, y, w, h, big, label, color = BLUE, size = 32) => {
  card(s, x, y, w, h);
  mid(s, big, { x, y: y + 0.08, w, h: h * 0.58, fontSize: size, bold: true, color, align: "center", fontFace: THEME.headFontFace });
  txt(s, label, { x: x + 0.1, y: y + h * 0.66, w: w - 0.2, h: h * 0.32, fontSize: 12.5, color: MUTED, align: "center" });
};
// bảng: hàng đầu xanh đậm, hàng xen kẽ, hàng hi được tô nổi
const table = (s, rows, x, y, colW, rowH = 0.42, size = 12, hi = -1) => {
  const data = rows.map((r, i) => r.map((c, j) => ({
    text: String(c),
    options: { fill: { color: i === 0 ? H.accent1 : i === hi ? PEACH : i % 2 ? "FFFFFF" : SOFT }, color: i === 0 ? "FFFFFF" : H.dk1, bold: i === 0 || j === 0 || i === hi },
  })));
  s.addTable(data, { x, y, w: colW.reduce((a, b) => a + b, 0), colW, rowH, fontSize: size, fontFace: "+mn-lt", valign: "middle", margin: [0.03, 0.08, 0.03, 0.1], border: { type: "solid", pt: 0.5, color: "E3E9F4" } });
};
// khối và mũi tên cho sơ đồ vẽ trực tiếp (sửa được trong PowerPoint)
const STYLE = { blue: ["E8EEF9", "34528F"], orange: ["FDF0DC", "C98A3C"], green: ["E4F2EA", "4E9272"], grey: ["F1F3F7", "9AA5B8"], navy: ["DFE6F3", "1C2D55"] };
const node = (s, x, y, w, h, title, sub, style = "blue", size = 12.5) => {
  const [f, l] = STYLE[style];
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.06, fill: { color: f }, line: { color: l, width: 1.25 } });
  const runs = [{ text: title, options: { bold: true, fontSize: size, color: H.dk1, breakLine: !!sub } }];
  if (sub) runs.push({ text: sub, options: { fontSize: size - 2, color: H.accent6 } });
  mid(s, runs, { x: x + 0.04, y, w: w - 0.08, h, align: "center" });
};
const line = (s, x1, y1, x2, y2, o = {}) => {
  const { color = "3A4660", dash = "solid", head = true, width = 1.25 } = o;
  s.addShape(pres.shapes.LINE, { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1), flipH: x2 < x1, flipV: y2 < y1,
    line: { color, width, dashType: dash, endArrowType: head ? "triangle" : "none" } });
};
const poly = (s, pts, o = {}) => pts.slice(1).forEach((p, i) => line(s, pts[i][0], pts[i][1], p[0], p[1], Object.assign({}, o, { head: o.head !== false && i === pts.length - 2 })));
const tag = (s, t, x, y, w, color = MUTED, size = 10.5, align = "center") => txt(s, t, { x, y, w, h: 0.22, fontSize: size, color, align });
const framed = (s, file, x, y, w, h) => {
  card(s, x, y, w, h);
  s.addImage({ path: file, x: x + 0.04, y: y + 0.04, w: w - 0.08, h: h - 0.08 });
};
const chartBase = { catAxisLabelFontFace: "+mn-lt", valAxisLabelFontFace: "+mn-lt", dataLabelFontFace: "+mn-lt", legendFontFace: "+mn-lt", titleFontFace: "+mn-lt",
  barDir: "col", barGrouping: "clustered", showTitle: true, titleFontSize: 13, titleColor: H.dk2, showValue: true, dataLabelPosition: "outEnd", dataLabelFontSize: 11,
  showLegend: true, legendPos: "b", legendFontSize: 11, catAxisLabelFontSize: 11.5, valAxisLabelFontSize: 10, valGridLine: { color: "E3E9F4", size: 0.5 }, catGridLine: { style: "none" } };

const page = (section, eyebrow, title, note) => {
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: section });
  txt(s, eyebrow.toUpperCase(), { x: 0.6, y: 0.38, w: 9, h: 0.24, fontSize: 11, bold: true, color: EYEBROW, charSpacing: 1 });
  s.addText(title, { placeholder: "title" });
  if (note) s.addNotes(note);
  return s;
};

// ================================================================ 1. Bìa
pres.addSection({ title: "Mở đầu" });
let s = pres.addSlide({ masterName: "COVER", sectionTitle: "Mở đầu" });
s.addImage({ path: ASSET("logo"), x: 0.6, y: 0.46, w: 1.35, h: 0.823 });
txt(s, [{ text: "TRƯỜNG ĐẠI HỌC CÔNG NGHỆ THÔNG TIN", options: { bold: true, breakLine: true } }, { text: "VÀ TRUYỀN THÔNG VIỆT – HÀN", options: { bold: true, breakLine: true } }, { text: "Khoa Khoa học máy tính", options: { color: MUTED } }],
  { x: 2.15, y: 0.55, w: 4.8, h: 0.7, fontSize: 12.5, color: NAVY });
txt(s, "ĐỒ ÁN CHUYÊN NGÀNH 2", { x: 0.6, y: 1.84, w: 6, h: 0.26, fontSize: 12.5, bold: true, color: EYEBROW, charSpacing: 1.5 });
s.addText("VivuGo", { placeholder: "title" });
txt(s, "Ứng dụng hướng dẫn du lịch tích hợp AI lập kế hoạch và cá nhân hóa xếp hạng địa điểm", { x: 0.6, y: 3.27, w: 5.9, h: 0.8, fontSize: 19, color: BLUE });
const lab = (t, x, y) => txt(s, t, { x, y, w: 3.2, h: 0.22, fontSize: 10.5, bold: true, color: MUTED, charSpacing: 1 });
lab("GIẢNG VIÊN HƯỚNG DẪN", 0.6, 4.5);
txt(s, "ThS. Lê Đình Nguyên", { x: 0.6, y: 4.78, w: 2.8, h: 0.28, fontSize: 14, bold: true, color: NAVY });
lab("THỜI GIAN", 0.6, 5.28);
txt(s, "Đà Nẵng, 11/2026", { x: 0.6, y: 5.56, w: 2.8, h: 0.28, fontSize: 14, bold: true, color: NAVY });
lab("NHÓM THỰC HIỆN  ·  LỚP 23SE2", 3.6, 4.5);
txt(s, "Lê Nhật Huy – 23IT102\nTrần Kim Thịnh – 23IT264\nNguyễn Thị Thùy Tiến – 23IT273", { x: 3.6, y: 4.78, w: 3.6, h: 0.95, fontSize: 14, bold: true, color: NAVY, lineSpacingMultiple: 1.15 });
framed(s, ASSET("web_home"), 7.0, 1.72, 5.35, 3.15);
framed(s, SHOT(27), 11.2, 2.9, 1.62, 3.42);
s.addNotes("Giới thiệu đề tài VivuGo, nhóm thực hiện và giảng viên hướng dẫn.");

// ================================================================ 2. Nội dung
s = page("Mở đầu", "Giới thiệu", "Nội dung trình bày");
[["flag", "Tổng quan đề tài", "Bài toán, mục tiêu và các nhóm chức năng chính", "Mở đầu"],
 ["layers", "Phân tích & thiết kế", "Kiến trúc, cơ sở dữ liệu, luồng đặt phòng", "Chương 2"],
 ["spark", "Xây dựng AI", "AI Planner, dữ liệu, mô hình, độ chính xác, test thật", "Chương 3"],
 ["phone", "Web, mobile & kiểm thử", "Giao diện sản phẩm, kiểm thử và triển khai", "Chương 3"],
 ["check", "Kết luận", "Kết quả, hạn chế và hướng phát triển", "Kết luận"]].forEach(([ic, h, b, ch], i) => {
  const x = 0.6 + i * 2.45;
  card(s, x, 1.7, 2.28, 3.95);
  serif(s, "0" + (i + 1), { x: x + 0.24, y: 1.98, w: 1, h: 0.5, fontSize: 28, color: EYEBROW });
  icon(s, ic, x + 1.46, 1.96, 0.56, i % 2 ? NAVY : BLUE);
  txt(s, h, { x: x + 0.24, y: 2.82, w: 1.88, h: 0.7, fontSize: 16, bold: true, color: NAVY });
  txt(s, b, { x: x + 0.24, y: 3.66, w: 1.88, h: 1.0, fontSize: 12.5, color: MUTED });
  card(s, x + 0.24, 4.96, 1.8, 0.38, PALE, false);
  mid(s, ch, { x: x + 0.24, y: 4.96, w: 1.8, h: 0.38, fontSize: 11.5, bold: true, color: BLUE, align: "center" });
});
strip(s, "compass", "Cơ sở lý thuyết và công nghệ (**Chương 1**) được lồng vào phần thiết kế và xây dựng.");

// ================================================================ 3. Bài toán
s = page("Mở đầu", "Tổng quan đề tài", "Bài toán: lập kế hoạch du lịch nhanh và đáng tin");
card(s, 0.6, 1.7, 5.0, 4.8);
serif(s, "Thực trạng", { x: 0.95, y: 1.98, w: 4, h: 0.35 });
[["split", "Thông tin rời rạc: du khách phải dùng nhiều ứng dụng bản đồ, đặt phòng, mạng xã hội, ghi chú"],
 ["alert", "Mô hình ngôn ngữ viết lịch trình nhanh nhưng có thể bịa địa điểm, giá, giờ mở cửa"],
 ["user", "Gợi ý thường xếp theo độ phổ biến, không theo sở thích từng người"],
 ["db", "Dữ liệu du lịch địa phương còn ít, thiếu giá và giờ mở cửa"]].forEach(([ic, t], i) => {
  const y = 2.62 + i * 0.95;
  icon(s, ic, 0.95, y, 0.48, i === 1 ? ORANGE : BLUE);
  mid(s, t, { x: 1.62, y: y - 0.1, w: 3.7, h: 0.7, fontSize: 13.5 });
});
serif(s, "Bốn mục tiêu của đề tài", { x: 6.0, y: 1.75, w: 6, h: 0.35 });
[["Một nền tảng đầy đủ", "Website, ứng dụng Flutter, cổng đối tác, cổng quản trị trên một backend REST"],
 ["AI lập kế hoạch đáng tin", "Chỉ dùng địa điểm có thật; có phương án dự phòng khi LLM lỗi hoặc quá hạn"],
 ["Mô hình gợi ý tự huấn luyện", "Tự thu thập dữ liệu, huấn luyện, đánh giá độ chính xác, tích hợp vào sản phẩm"],
 ["Kiểm thử và triển khai thật", "Kiểm thử tự động, đưa lên máy chủ và kiểm tra trên môi trường production"]].forEach(([h, b], i) => {
  const y = 2.25 + i * 1.08;
  card(s, 6.0, y, 6.73, 0.94);
  num(s, i + 1, 6.2, y + 0.21, CYCLE[i]);
  txt(s, h, { x: 6.95, y: y + 0.15, w: 5.6, h: 0.3, fontSize: 15, bold: true, color: NAVY });
  txt(s, b, { x: 6.95, y: y + 0.5, w: 5.68, h: 0.3, fontSize: 12, color: MUTED });
});

// ================================================================ 4. Chức năng
s = page("Mở đầu", "Tổng quan đề tài", "Tám nhóm chức năng chính");
[["compass", "Khám phá & bản đồ", "Tìm kiếm, lọc, bản đồ, thời tiết, chi tiết địa điểm, đánh giá"],
 ["spark", "AI Planner & trợ lý", "Lập lịch trình theo ngân sách, sở thích; trò chuyện hỏi đáp"],
 ["heart", "Gợi ý “Dành cho bạn”", "Điểm phù hợp %, lý do gợi ý, khảo sát sở thích, yêu thích"],
 ["bed", "Đặt phòng & thanh toán", "Giữ phòng 15 phút, thanh toán PayOS, thông báo trạng thái"],
 ["fork", "Đặt bàn nhà hàng", "Chọn khung giờ, số người; đối tác xác nhận hoặc từ chối"],
 ["chat", "Cộng đồng & tin tức", "Chuyến đi chia sẻ, lịch trình mẫu, bài viết, thông báo đẩy"],
 ["shop", "Cổng đối tác", "Quản lý cơ sở lưu trú, phòng, giá, lịch trống, nhà hàng"],
 ["shield", "Cổng quản trị", "Kiểm duyệt, đối soát, người dùng, trung tâm AI, mô hình gợi ý"]].forEach(([ic, h, b], i) => {
  const x = 0.6 + (i % 4) * 3.07, y = 1.7 + Math.floor(i / 4) * 2.18;
  card(s, x, y, 2.92, 2.0);
  icon(s, ic, x + 0.24, y + 0.22, 0.54, [BLUE, NAVY, ORANGE, SKY][i % 4]);
  txt(s, h, { x: x + 0.24, y: y + 0.92, w: 2.55, h: 0.32, fontSize: 15, bold: true, color: NAVY });
  txt(s, b, { x: x + 0.24, y: y + 1.3, w: 2.5, h: 0.62, fontSize: 12.5, color: MUTED });
});
strip(s, "phone", "Bốn giao diện (**web, quản trị, đối tác, di động**) dùng chung một API REST /v1.", 6.1, false, 0.6, 12.13, 0.68);

// ================================================================ 5. Kiến trúc
pres.addSection({ title: "Phân tích thiết kế" });
s = page("Phân tích thiết kế", "Phân tích & thiết kế", "Kiến trúc: một backend phục vụ bốn giao diện",
  "Backend NestJS dạng modular monolith, 26 module nghiệp vụ. Mô hình học máy huấn luyện offline và xuất ra JSON.");
card(s, 0.6, 1.7, 8.2, 5.05);
[["Website", "React 19 + Vite"], ["Quản trị", "Next.js 15"], ["Đối tác", "Next.js 15"], ["Di động", "Flutter"]].forEach(([a, b], i) => {
  node(s, 0.88 + i * 1.94, 1.95, 1.74, 0.66, a, b, "grey");
  line(s, 1.75 + i * 1.94, 2.61, 1.75 + i * 1.94, 3.07);
});
tag(s, "REST /v1 qua HTTPS", 1.9, 2.72, 1.6, MUTED, 10);
s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.88, y: 3.07, w: 7.64, h: 1.92, rectRadius: 0.06, fill: { color: "F7F9FD" }, line: { color: "34528F", width: 1.25, dashType: "dash" } });
txt(s, "Backend NestJS 11 – modular monolith", { x: 1.05, y: 3.15, w: 5, h: 0.26, fontSize: 12, bold: true, color: BLUE });
[["Auth · Hồ sơ", "grey"], ["Catalog · Địa điểm", "grey"], ["Booking · Payment", "grey"], ["Nhà hàng · Chuyến đi", "grey"],
 ["AI: Planner, Chat", "orange"], ["Personalization: Ranker", "orange"], ["Review · Tương tác", "grey"], ["Thông báo · Quản trị", "grey"]].forEach(([t, st], i) =>
  node(s, 1.05 + (i % 4) * 1.86, 3.5 + Math.floor(i / 4) * 0.7, 1.72, 0.58, t, "", st, 11));
node(s, 0.88, 5.55, 2.2, 0.95, "PostgreSQL 17", "Supabase · 62 bảng", "blue");
node(s, 3.33, 5.55, 2.3, 0.95, "ML pipeline (Python)", "offline · ranker-v1.json", "green");
node(s, 5.88, 5.55, 2.64, 0.95, "Dịch vụ ngoài", "Firebase · PayOS · LLM · Cloudinary · SerpApi · Open-Meteo", "orange");
line(s, 1.98, 4.99, 1.98, 5.55);
line(s, 4.48, 5.55, 4.48, 4.99, { color: "4E9272" });
line(s, 7.2, 4.99, 7.2, 5.55);
tag(s, "Prisma", 2.07, 5.16, 0.8, MUTED, 10, "left");
tag(s, "nạp JSON khi khởi động", 4.57, 5.16, 1.8, MUTED, 10, "left");
side(s, [["server", "NestJS 11", "26 module nghiệp vụ, khoảng 200 endpoint /v1"], ["db", "Supabase PostgreSQL", "62 bảng, truy cập qua Prisma 6"],
  ["key", "Firebase", "Xác thực bằng ID token; gửi thông báo đẩy FCM"], ["spark", "Hai module AI", "Khi phục vụ không cần máy chủ Python"]], 9.15, 1.75, 3.6);

// ================================================================ 6. CSDL
s = page("Phân tích thiết kế", "Phân tích & thiết kế", "Cơ sở dữ liệu: 62 bảng, đây là các bảng lõi");
card(s, 0.6, 1.7, 8.6, 5.05);
const ent = (x, y, name, fields, st = "blue") => {
  const [f, l] = STYLE[st];
  s.addShape(pres.shapes.RECTANGLE, { x, y, w: 1.8, h: 0.34 + fields.length * 0.235 + 0.08, fill: { color: "FFFFFF" }, line: { color: l, width: 1.25 } });
  s.addShape(pres.shapes.RECTANGLE, { x, y, w: 1.8, h: 0.34, fill: { color: f }, line: { color: l, width: 1.25 } });
  mid(s, name, { x, y, w: 1.8, h: 0.34, fontSize: 11.5, bold: true, align: "center" });
  txt(s, fields.join("\n"), { x: x + 0.1, y: y + 0.38, w: 1.66, h: fields.length * 0.235, fontSize: 10.5, color: MUTED });
};
const X = [0.9, 3.01, 5.18, 7.15];
ent(X[0], 1.98, "users", ["PK id", "firebase_uid", "primary_role", "status"], "navy");
ent(X[0], 3.75, "user_interactions", ["FK user_id", "entity_type, event", "model_version"], "orange");
ent(X[0], 5.35, "reviews", ["FK user_id", "FK place_id", "rating, status"], "grey");
ent(X[1], 1.98, "bookings", ["booking_code", "FK user_id", "status, total_minor", "expires_at"], "orange");
ent(X[1], 3.75, "payments", ["FK booking_id", "provider, status", "amount_minor"], "orange");
ent(X[1], 5.35, "places", ["PK id", "name, city", "category, rating_avg"], "green");
ent(X[2], 1.98, "accommodations", ["FK partner_id", "name", "bookability", "status"], "blue");
ent(X[2], 3.75, "inventory_holds", ["FK booking_id", "FK room_type_id", "units, expires_at"], "orange");
ent(X[3], 3.0, "room_types", ["FK accommodation_id", "base_price_minor", "total_units"], "blue");
ent(X[3], 4.85, "room_inventory", ["FK room_type_id", "stay_date", "booked / held units"], "blue");
const rel = (pts) => poly(s, pts, { head: false, color: "6B7690" });
rel([[X[0] + 1.8, 2.5], [X[1], 2.5]]);
rel([[1.8, 3.34], [1.8, 3.75]]);
rel([[X[0], 2.9], [0.74, 2.9], [0.74, 5.8], [X[0], 5.8]]);
rel([[X[0] + 1.8, 5.9], [X[1], 5.9]]);
rel([[X[2], 2.5], [X[1] + 1.8, 2.5]]);
rel([[3.91, 3.34], [3.91, 3.75]]);
rel([[X[1] + 1.8, 3.1], [5.0, 3.1], [5.0, 4.1], [X[2], 4.1]]);
rel([[X[2] + 1.8, 2.5], [8.05, 2.5], [8.05, 3.0]]);
rel([[8.05, 4.13], [8.05, 4.85]]);
rel([[X[3], 3.6], [7.07, 3.6], [7.07, 4.4], [X[2] + 1.8, 4.4]]);
tag(s, "Đường nối: quan hệ khóa ngoại 1 – n", 5.2, 6.35, 3.8, MUTED, 10, "right");
bullets(s, ["**Người dùng:** lịch sử tương tác được dùng cho cá nhân hóa",
  "**Tồn kho phòng** theo từng đêm, tách số đã đặt và số đang giữ",
  "**Giữ phòng** có hạn expires_at; quá hạn thì trả lại tồn kho",
  "**Tiền** lưu bằng số nguyên (total_minor, amount_minor)",
  "Lược đồ quản lý bằng **Prisma migration**"], 9.5, 1.85, 3.3, 0.88);

// ================================================================ 7. Đặt phòng
s = page("Phân tích thiết kế", "Phân tích & thiết kế", "Luồng đặt phòng: giữ chỗ trước, thanh toán sau");
card(s, 0.6, 1.7, 8.2, 5.05);
const PX = [1.55, 3.7, 5.85, 7.85];
[["Du khách", "web / app", "grey"], ["Backend", "NestJS", "navy"], ["PostgreSQL", "Supabase", "blue"], ["PayOS", "cổng thanh toán", "orange"]].forEach(([a, b, st], i) => {
  node(s, PX[i] - 0.73, 1.92, 1.46, 0.6, a, b, st, 12);
  line(s, PX[i], 2.52, PX[i], 6.5, { head: false, dash: "dash", color: "AAB4C8", width: 0.75 });
});
[[0, 1, "Chọn phòng, bấm đặt", 1.57, 2.1], [1, 2, "Transaction: giữ tồn 15 phút", 3.72, 2.1], [1, 3, "Tạo liên kết thanh toán", 3.72, 2.1], [1, 0, "Trả liên kết PayOS", 1.57, 2.1],
 [0, 3, "Du khách trả tiền trên trang PayOS", 3.72, 4.1], [1, 3, "Đồng bộ trạng thái thanh toán", 3.72, 2.1], [1, 2, "Chuyển đơn sang PAID", 3.72, 2.1], [1, 0, "Thông báo đẩy FCM", 1.57, 2.1]].forEach(([a, b, t, lx, lw], i) => {
  const y = 2.98 + i * 0.47;
  line(s, PX[a], y, PX[b], y, { color: i === 4 ? "C98A3C" : "34528F", dash: b < a ? "dash" : "solid" });
  txt(s, `${i + 1}. ${t}`, { x: lx, y: y - 0.23, w: lw, h: 0.2, fontSize: 10.5, align: "center" });
});
[["Tạo đơn chờ thanh toán", "PENDING_PAYMENT: kiểm tra phòng trống và giữ chỗ"], ["Thanh toán qua PayOS", "Backend tạo liên kết, người dùng trả tiền trên trang PayOS"],
 ["Xác nhận trạng thái", "Đồng bộ với PayOS, chuyển PAID và gửi thông báo"], ["Đối tác theo dõi", "Đơn chuyển CONFIRMED, hiện trên cổng đối tác"]].forEach(([h, b], i) => {
  const y = 1.75 + i * 0.97;
  num(s, i + 1, 9.15, y + 0.08, CYCLE[i]);
  txt(s, h, { x: 9.9, y: y + 0.04, w: 2.85, h: 0.3, fontSize: 14, bold: true, color: NAVY });
  txt(s, b, { x: 9.9, y: y + 0.36, w: 2.85, h: 0.56, fontSize: 12, color: MUTED });
});
strip(s, "check", "Quá hạn giữ: đơn **EXPIRED**, trả lại tồn kho", 5.8, true, 9.15, 3.58, 0.95);

// ================================================================ 8. Hai lớp AI
pres.addSection({ title: "Xây dựng AI" });
s = page("Xây dựng AI", "Xây dựng AI", "Hai lớp AI: LLM đề xuất, backend quyết định");
const layer = (x, ic, color, h, items) => {
  card(s, x, 1.7, 5.98, 2.75);
  icon(s, ic, x + 0.3, 1.94, 0.58, color);
  serif(s, h, { x: x + 1.08, y: 2.07, w: 4.7, h: 0.35 });
  bullets(s, items, x + 0.34, 2.78, 5.4, 0.4, 13.5);
};
layer(0.6, "chat", BLUE, "Lớp 1 · Mô hình ngôn ngữ (LLM)", ["Gọi qua provider registry theo chuẩn API OpenAI", "Hiểu yêu cầu, đề xuất nhóm điểm và chủ đề từng ngày", "Không được tự tạo địa điểm, giá, giờ mở cửa", "Dùng cho **AI Planner** và **trợ lý trò chuyện**"]);
layer(6.75, "chart", ORANGE, "Lớp 2 · Mô hình tự huấn luyện", ["**Logistic Regression** với 29 đặc trưng", "Chấm xác suất phù hợp giữa người dùng và địa điểm", "Hiển thị “Phù hợp NN%” và tối đa 3 lý do", "Dùng cho “Dành cho bạn”, sắp xếp, AI Planner"]);
card(s, 0.6, 4.68, 12.13, 1.14);
[["Ứng viên thật", "lấy từ catalog", "blue"], ["Ranker xếp hạng", "theo người dùng, ngữ cảnh", "orange"], ["LLM đề xuất", "JSON, chỉ dùng mã", "navy"], ["Backend kiểm tra", "bỏ mã lạ, xếp lịch", "green"]].forEach(([a, b, st], i) => {
  const x = 0.95 + i * 3.04;
  node(s, x, 4.93, 2.35, 0.66, a, b, st, 13);
  if (i < 3) line(s, x + 2.39, 5.26, x + 3.0, 5.26, { width: 2 });
});
strip(s, "shield", "Mọi địa điểm trong kết quả đều là **bản ghi có thật** trong catalog; LLM lỗi thì hệ thống dùng **phương án dự phòng**.");

// ================================================================ 9. Planner
s = page("Xây dựng AI", "Xây dựng AI  ·  AI Travel Planner", "AI Planner: từ yêu cầu đến lịch trình",
  "Dữ liệu LLM trả về là JSON, chỉ tham chiếu mã S/P/R của các ứng viên đã gửi.");
card(s, 0.6, 1.7, 5.6, 5.05);
const FX = 1.05, FW = 2.9;
[["Yêu cầu người dùng", "điểm đến, ngày, người, ngân sách", "grey"], ["catalog.search + weather.get", "ứng viên thật, dự báo", "blue"], ["ranking.score", "Logistic Regression + ngữ cảnh", "orange"],
 ["LLM đề xuất JSON", "chỉ dùng mã S1 / P1 / R1", "navy"], ["Backend kiểm tra, xếp lịch", "giờ mở cửa, quãng đường, mưa", "green"], ["Lịch trình + chi phí + cảnh báo", "người dùng chỉnh sửa được", "grey"]].forEach(([a, b, st], i) => {
  const y = 1.93 + i * 0.79;
  node(s, FX, y, FW, 0.56, a, b, st, 12);
  if (i < 5) line(s, FX + FW / 2, y + 0.56, FX + FW / 2, y + 0.79);
});
node(s, 4.45, 4.0, 1.45, 0.86, "Dự phòng", "xếp theo quy tắc", "orange", 12);
poly(s, [[3.95, 4.58], [4.45, 4.58]], { dash: "dash", color: "C98A3C" });
poly(s, [[5.18, 4.86], [5.18, 5.37], [3.95, 5.37]], { dash: "dash", color: "C98A3C" });
tag(s, "lỗi / quá hạn", 4.3, 3.72, 1.7, EYEBROW, 10.5);
[["Lấy ứng viên thật", "Tối đa 24 điểm, 16 quán, 12 chỗ ở cho một yêu cầu; khử trùng lặp"],
 ["Xếp hạng cá nhân hóa", "Xác suất mô hình × hệ số: đóng cửa 0,5 · mưa (điểm ngoài trời) 0,8 · xa hơn 25 km 0,85"],
 ["LLM đề xuất", "Chỉ được chọn mã trong danh sách đã gửi; mã lạ bị loại"],
 ["Backend xếp lịch", "Một chỗ ở cho cả chuyến, chia cụm theo ngày; chuyến tối đa 14 ngày"],
 ["Chi phí và cảnh báo", "Giá lấy từ catalog; cảnh báo mưa ≥ 60%, nóng ≥ 35°C, vượt ngân sách"]].forEach(([h, b], i) => {
  const y = 1.7 + i * 1.02;
  card(s, 6.5, y, 6.23, 0.93);
  num(s, i + 1, 6.68, y + 0.2, CYCLE[i % 4]);
  txt(s, h, { x: 7.4, y: y + 0.09, w: 5.2, h: 0.28, fontSize: 14.5, bold: true, color: NAVY });
  txt(s, b, { x: 7.4, y: y + 0.39, w: 5.2, h: 0.5, fontSize: 12, color: MUTED });
});

// ================================================================ 10. Dữ liệu
s = page("Xây dựng AI", "Xây dựng AI  ·  Mô hình gợi ý", "Dữ liệu huấn luyện: thu thập thật, đã ẩn danh");
[["840", "địa điểm: Đà Nẵng, Huế, Hội An"], ["458", "người đánh giá (đã ẩn danh)"], ["991", "đánh giá từ Google Maps"], ["2.615", "cặp mẫu dương / âm"]].forEach(([b, l], i) =>
  stat(s, 0.6 + i * 3.07, 1.65, 2.92, 1.28, b, l, [BLUE, EYEBROW, NAVY, SKY][i]));
card(s, 0.6, 3.15, 7.4, 3.6);
s.addChart(pres.charts.BAR, [{ name: "Số đánh giá", labels: ["1 sao", "2 sao", "3 sao", "4 sao", "5 sao"], values: [27, 12, 40, 141, 771] }],
  Object.assign({}, chartBase, { x: 0.75, y: 3.3, w: 7.1, h: 3.3, title: "Phân bố số sao của 991 đánh giá (lệch tích cực)", chartColors: [H.accent1], showLegend: false }));
[["globe", "Thu thập qua SerpApi", "Tìm địa điểm → người đánh giá → lịch sử đánh giá của từng người trong vùng"],
 ["shield", "Ẩn danh", "Định danh người đánh giá được băm SHA-256 trước khi huấn luyện"],
 ["check", "Gán nhãn", "≥ 4 sao là dương, ≤ 2 sao là âm, bỏ 3 sao; mỗi mẫu dương thêm 4 mẫu âm cùng thành phố"],
 ["key", "Chống rò rỉ", "Tín hiệu cộng tác được tính sau khi bỏ chính người đang xét"]].forEach(([ic, h, b], i) => {
  const y = 3.2 + i * 0.9;
  icon(s, ic, 8.3, y + 0.06, 0.52, CYCLE[i]);
  txt(s, h, { x: 9.0, y: y + 0.01, w: 3.75, h: 0.28, fontSize: 14, bold: true, color: NAVY });
  txt(s, b, { x: 9.0, y: y + 0.3, w: 3.75, h: 0.56, fontSize: 11.5, color: MUTED });
});

// ================================================================ 11. Mô hình
s = page("Xây dựng AI", "Xây dựng AI  ·  Mô hình gợi ý", "Logistic Regression với 29 đặc trưng");
card(s, 0.6, 1.7, 12.13, 1.2);
[["Thu thập", "SerpApi", "grey"], ["Làm sạch, gán nhãn", "ẩn danh", "blue"], ["Tạo đặc trưng", "29 đặc trưng", "blue"], ["Huấn luyện", "scikit-learn", "orange"], ["Xuất mô hình", "ranker-v1.json", "green"], ["Phục vụ", "TypeScript, NestJS", "navy"]].forEach(([a, b, st], i) => {
  const x = 0.82 + i * 2.0;
  node(s, x, 1.97, 1.68, 0.66, a, b, st, 12);
  if (i < 5) line(s, x + 1.7, 2.3, x + 1.98, 2.3, { width: 1.75 });
});
table(s, [["Nhóm", "Số", "Đặc trưng", "Ý nghĩa"],
  ["Hồ sơ người dùng", "11", "u_style (10 chiều), u_hist_n", "Tỉ lệ nhóm địa điểm từng thích, trộn với sở thích khai báo; số tương tác"],
  ["Địa điểm", "15", "i_group (10), i_type (3), i_rating_bayes, i_log_reviews", "Nhóm, loại; điểm đánh giá hiệu chỉnh Bayes (m = 20); log số lượt đánh giá"],
  ["Tương tác", "3", "x_style_match, x_cooc, x_same_city_as_hist", "Độ hợp sở thích (cosine), tín hiệu cộng tác, cùng thành phố với lịch sử"]],
  0.6, 3.15, [2.0, 0.6, 4.13, 5.4], 0.54, 12.5);
[["10", "hệ số C, chọn theo NDCG@10 trên tập validation (thử 0,01 · 0,1 · 1 · 10)"], ["balanced", "trọng số lớp, bù việc mẫu dương ít hơn mẫu âm"], ["45", "ca đối chiếu Python – TypeScript, sai lệch không quá 0,000001"]].forEach(([b, l], i) => {
  const x = 0.6 + i * 4.1;
  card(s, x, 5.55, 3.93, 1.2);
  mid(s, b, { x: x + 0.08, y: 5.55, w: 1.55, h: 1.2, fontSize: i === 1 ? 20 : 30, bold: true, color: [BLUE, EYEBROW, NAVY][i], align: "center", fontFace: THEME.headFontFace });
  mid(s, l, { x: x + 1.72, y: 5.55, w: 2.08, h: 1.2, fontSize: 12.5, color: MUTED });
});

// ================================================================ 12. Độ chính xác
s = page("Xây dựng AI", "Xây dựng AI  ·  Đánh giá", "Độ chính xác: ROC-AUC 0,892, vượt baseline");
[["82,6%", "Accuracy"], ["81,5%", "Recall (ít bỏ sót điểm phù hợp)"], ["0,892", "ROC-AUC"], ["62,9%", "HitRate@10: điểm đúng lọt top 10"]].forEach(([b, l], i) =>
  stat(s, 0.6 + i * 3.07, 1.65, 2.92, 1.32, b, l, [BLUE, EYEBROW, NAVY, SKY][i]));
table(s, [["Mô hình", "Accuracy", "Precision", "Recall", "F1", "ROC-AUC", "NDCG@10"],
  ["Xếp theo độ phổ biến (baseline)", "0,782", "0,468", "0,709", "0,564", "0,813", "0,251"],
  ["Logistic Regression (đang dùng)", "0,826", "0,542", "0,815", "0,651", "0,892", "0,310"],
  ["Random Forest", "0,950", "0,879", "0,867", "0,873", "0,975", "0,901"],
  ["Gradient Boosting", "0,935", "0,822", "0,861", "0,841", "0,961", "0,698"]], 0.6, 3.22, [3.63, 1.4, 1.4, 1.4, 1.4, 1.4, 1.5], 0.44, 13, 2);
txt(s, "Tầng A: chia 5 phần theo người dùng (GroupKFold), 424 người · 519 lượt truy vấn. NDCG@10: xếp 1 điểm đúng giữa 99 điểm âm.",
  { x: 0.6, y: 5.52, w: 12.1, h: 0.28, fontSize: 11.5, color: MUTED });
strip(s, "chart", "NDCG@10 hơn baseline **+0,059** [CI 95%: 0,028; 0,089]; ở tầng cá nhân hóa (25 người) **+0,179** [0,075; 0,295]. Khoảng tin cậy không chứa 0.");

// ================================================================ 13. Vì sao LR
s = page("Xây dựng AI", "Xây dựng AI  ·  Đánh giá", "Vì sao chọn LR dù Random Forest điểm cao hơn?");
card(s, 0.6, 1.7, 7.4, 5.05);
const cats = ["Phổ biến", "Logistic Reg.", "Random Forest", "Gradient Boost."];
s.addChart(pres.charts.BAR, [
  { name: "Tầng A (phần lớn địa điểm đã thấy)", labels: cats, values: [0.251, 0.31, 0.901, 0.698] },
  { name: "Địa điểm chưa thấy", labels: cats, values: [0.26, 0.246, 0.271, 0.23] },
], Object.assign({}, chartBase, { x: 0.75, y: 1.85, w: 7.1, h: 4.75, title: "NDCG@10: địa điểm đã thấy và chưa thấy", chartColors: [H.accent4, H.accent2], dataLabelFormatCode: "0.00", valAxisMaxVal: 1, valAxisMinVal: 0 }));
["Điểm cao của RF chủ yếu do **ghi nhớ địa điểm**: 89,7% cặp dương khi kiểm tra trùng địa điểm dương lúc huấn luyện (cặp âm: 17,3%)",
  "Với địa điểm mới, các mô hình **gần ngang nhau**",
  "Recall trên địa điểm mới: RF còn **0,115**, LR giữ **0,782** (ROC-AUC 0,877)",
  "LR **giải thích được** và viết lại bằng TypeScript đơn giản"].forEach((t, i) => bullets(s, [t], 8.35, [1.82, 2.92, 3.57, 4.42][i], 4.4, i ? 0.64 : 0.98, 13.5));
card(s, 8.35, 5.2, 4.38, 1.55, PEACH, false);
icon(s, "alert", 8.55, 5.36, 0.44, ORANGE);
mid(s, "Đã sửa 2 lỗi rò rỉ dữ liệu", { x: 9.14, y: 5.36, w: 3.5, h: 0.44, fontSize: 14, bold: true, color: EYEBROW });
txt(s, "Tín hiệu cộng tác tự chứa người đang xét (hệ số 3,73 → 0,065) và các địa điểm chỉ xuất hiện từ người đánh giá.", { x: 8.55, y: 5.92, w: 4.05, h: 0.75, fontSize: 12.5 });

// ================================================================ 14. Test gợi ý
s = page("Xây dựng AI", "Xây dựng AI  ·  Kiểm thử thực tế", "Test thật: gợi ý đổi theo thời tiết và sở thích");
const tc = RT.prod_clear.items, tr = RT.prod_rain.items;
const rows = [["#", "Trời quang", "Trời mưa"]];
for (let i = 0; i < 7; i++) rows.push([i + 1, `${tc[i].name} · ${tc[i].pct}%`, `${tr[i].name} · ${tr[i].pct}%`]);
serif(s, "Server production · Đà Nẵng · khách chưa đăng nhập", { x: 0.6, y: 1.7, w: 6.9, h: 0.3, fontSize: 14 });
table(s, rows, 0.6, 2.12, [0.45, 3.32, 3.33], 0.44, 11.5);
card(s, 7.95, 1.7, 4.78, 4.05);
s.addChart(pres.charts.BAR, [
  { name: "Chưa có hồ sơ", labels: ["Thích văn hóa", "Thích biển", "Thích ăn uống"], values: [19, 34, 43.3] },
  { name: "Có sở thích khai báo", labels: ["Thích văn hóa", "Thích biển", "Thích ăn uống"], values: [9.1, 15, 34.8] },
], Object.assign({}, chartBase, { x: 8.05, y: 1.8, w: 4.6, h: 3.85, title: "Hạng TB của nhóm ưa thích (thấp = tốt)", titleFontSize: 12, chartColors: [H.accent4, H.accent2], dataLabelFormatCode: "General", valAxisMaxVal: 50, valAxisMinVal: 0 }));
strip(s, "alert", "Khi mưa, nhiều điểm ngoài trời rời nhóm đầu. **Hạn chế:** điểm rất nổi tiếng gần chạm 100%; nhà hàng vẫn xếp sau điểm tham quan. (Biểu đồ: 60 ứng viên thật, chấm bằng mã phục vụ của backend.)", 5.98, true);

// ================================================================ 15. Test Planner
s = page("Xây dựng AI", "Xây dựng AI  ·  Kiểm thử thực tế", "Test thật: AI Planner lập lịch 2 ngày ở Đà Nẵng");
const prow = [["Ngày", "Giờ", "Địa điểm", "Cách điểm trước"]];
PL.days.forEach((d, di) => d.items.forEach((it) => prow.push([`Ngày ${di + 1}`, `${it.startTime}–${it.endTime}`, it.title.split(" :")[0].replace(/\s*,\s*QUẢNG NAM/, "").replace("ĐẶC SẢN HỘI AN", "Đặc sản Hội An"),
  it.distanceMetersFromPrevious == null ? "–" : (it.distanceMetersFromPrevious / 1000).toFixed(1).replace(".", ",") + " km"])));
table(s, prow, 0.6, 1.7, [1.0, 1.45, 3.9, 1.65], 0.43, 12);
[["15,9 s", "thời gian tạo lịch, gồm cả gọi LLM"], ["8/8", "điểm trong lịch có thật trong catalog"], ["88%", "khả năng mưa ngày 1: có cảnh báo, ưu tiên trong nhà"]].forEach(([b, l], i) => {
  const y = 1.7 + i * 1.31;
  card(s, 8.9, y, 3.83, 1.16);
  mid(s, b, { x: 8.95, y, w: 1.65, h: 1.16, fontSize: 27, bold: true, color: [BLUE, EYEBROW, NAVY][i], align: "center", fontFace: THEME.headFontFace });
  mid(s, l, { x: 10.7, y, w: 1.9, h: 1.16, fontSize: 12.5, color: MUTED });
});
txt(s, rich(`Đầu vào: 2 người, ngân sách 4.000.000 đ, thích văn hóa và ẩm thực, đi xe máy. Chỗ ở: **${PL.lodging.title}**, 1.250.000 đ/đêm.`),
  { x: 0.6, y: 5.72, w: 12.1, h: 0.3, fontSize: 12.5 });
strip(s, "pin", "**Hạn chế:** ngày 2 đi Hội An, cách chỗ ở khoảng 23 km. Một số mục chưa có giá nên tổng chi phí mới là ước tính một phần.", 6.18, true, 0.6, 12.13, 0.6);

// ================================================================ 16. Web
pres.addSection({ title: "Web, mobile, kiểm thử" });
s = page("Web, mobile, kiểm thử", "Xây dựng web & mobile", "Website và cổng quản trị");
framed(s, ASSET("web_foryou"), 0.6, 1.7, 7.3, 3.74);
txt(s, "Mục “Dành cho bạn”: điểm phù hợp (%) và lý do gợi ý; nút “Không quan tâm”", { x: 0.6, y: 5.55, w: 7.3, h: 0.3, fontSize: 12.5, color: MUTED });
framed(s, ASSET("web_planner"), 8.2, 1.7, 2.28, 1.79);
txt(s, "AI Planner", { x: 10.65, y: 1.85, w: 2.1, h: 0.3, fontSize: 14.5, bold: true, color: NAVY });
txt(s, "Nhập điểm đến, ngày, ngân sách, phong cách du lịch", { x: 10.65, y: 2.2, w: 2.1, h: 0.9, fontSize: 12, color: MUTED });
framed(s, ASSET("web_aihub"), 8.2, 3.65, 2.28, 1.79);
txt(s, "Trung tâm AI", { x: 10.65, y: 3.8, w: 2.1, h: 0.3, fontSize: 14.5, bold: true, color: NAVY });
txt(s, "Quản trị nhà cung cấp LLM, prompt, bật tắt tính năng, nhật ký", { x: 10.65, y: 4.15, w: 2.1, h: 0.9, fontSize: 12, color: MUTED });
strip(s, "globe", "Website khách dùng **React 19 + Vite**; cổng quản trị và đối tác dùng **Next.js 15**; cả ba đã triển khai trên **Vercel**.");

// ================================================================ 17. Mobile
s = page("Web, mobile, kiểm thử", "Xây dựng web & mobile", "Ứng dụng di động Flutter");
[[27, "Trang chủ: “Dành cho bạn”"], [28, "Khám phá và bộ lọc"], [29, "Chi tiết địa điểm"]].forEach(([n, cap], i) => {
  const x = 0.6 + i * 2.55;
  framed(s, SHOT(n), x, 1.7, 2.18, 4.58);
  txt(s, cap, { x: x - 0.1, y: 6.42, w: 2.38, h: 0.3, fontSize: 12, color: MUTED, align: "center" });
});
side(s, [["phone", "Điều hướng gọn", "Bốn tab và nút AI ở giữa; dùng Riverpod quản lý trạng thái, go_router định tuyến"],
  ["refresh", "Dùng chung API", "Gọi cùng API /v1 với website nên dữ liệu và điểm phù hợp thống nhất"],
  ["heart", "Phản hồi người dùng", "Yêu thích, “Không quan tâm”, khảo sát sở thích được ghi lại để huấn luyện lại"],
  ["key", "Đăng nhập & thông báo", "Firebase Authentication (email, Google) và thông báo đẩy FCM"]], 8.45, 1.8, 4.3, 1.2);

// ================================================================ 18. Kiểm thử & triển khai
s = page("Web, mobile, kiểm thử", "Kiểm thử & triển khai", "Kiểm thử đạt toàn bộ, hệ thống đã chạy thật");
[["602/602", "kiểm thử backend (Jest, 67 bộ)"], ["156/156", "kiểm thử ứng dụng Flutter"], ["22/22", "kiểm thử pipeline học máy"], ["3/3", "web, quản trị, đối tác build đạt"]].forEach(([b, l], i) =>
  stat(s, 0.6 + i * 3.07, 1.65, 2.92, 1.32, b, l, [BLUE, EYEBROW, NAVY, SKY][i]));
card(s, 0.6, 3.2, 12.13, 2.62);
node(s, 0.95, 3.48, 2.3, 0.82, "Web · Admin · Partner", "Vercel", "grey");
node(s, 0.95, 4.68, 2.3, 0.82, "Ứng dụng Android", "Flutter", "grey");
s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 4.05, y: 3.42, w: 5.05, h: 2.18, rectRadius: 0.06, fill: { color: "F7F9FD" }, line: { color: "34528F", width: 1.25, dashType: "dash" } });
txt(s, "VPS Ubuntu 24.04", { x: 4.25, y: 3.52, w: 3, h: 0.26, fontSize: 12, bold: true, color: BLUE });
node(s, 4.3, 4.05, 1.95, 1.1, "Caddy", "reverse proxy, HTTPS tự động", "orange");
node(s, 6.95, 4.05, 1.95, 1.1, "NestJS API", "chạy bằng PM2, cổng nội bộ", "navy");
node(s, 9.95, 3.48, 2.45, 0.82, "Supabase", "PostgreSQL 17", "blue");
node(s, 9.95, 4.68, 2.45, 0.82, "Dịch vụ ngoài", "Firebase · PayOS · LLM", "green");
line(s, 3.25, 3.89, 4.3, 4.45);
line(s, 3.25, 5.09, 4.3, 4.75);
line(s, 6.25, 4.6, 6.95, 4.6, { width: 1.75 });
line(s, 8.9, 4.45, 9.95, 3.89);
line(s, 8.9, 4.75, 9.95, 5.09);
tag(s, "HTTPS", 3.15, 4.49, 0.8);
strip(s, "server", "Kiểm thử phần AI gồm đặc trưng, chống rò rỉ dữ liệu và **45 ca đối chiếu Python – TypeScript** (nằm trong bộ Jest).");

// ================================================================ 19. Kết luận
pres.addSection({ title: "Kết luận" });
s = page("Kết luận", "Kết luận", "Kết luận và hướng phát triển");
card(s, 0.6, 1.7, 6.3, 4.1);
serif(s, "Kết quả đạt được", { x: 0.92, y: 1.95, w: 5, h: 0.35 });
["Nền tảng **4 giao diện** trên một backend, đã triển khai thật",
 "AI Planner **chỉ dùng địa điểm có thật**, có phương án dự phòng",
 "Mô hình tự huấn luyện: **Accuracy 82,6%, ROC-AUC 0,892**, vượt baseline độ phổ biến",
 "Kiểm thử tự động đạt toàn bộ: **602 + 156 + 22** ca"].forEach((t, i) => {
  const y = 2.55 + i * 0.78;
  num(s, i + 1, 0.92, y + 0.04, CYCLE[i]);
  mid(s, rich(t), { x: 1.65, y, w: 5.0, h: 0.62, fontSize: 13.5 });
});
serif(s, "Hướng phát triển", { x: 7.3, y: 1.75, w: 5, h: 0.35 });
side(s, [["refresh", "Huấn luyện lại bằng dữ liệu VivuGo", "Thu thêm khảo sát, tương tác thật; thử nghiệm A/B"],
  ["fork", "Mô hình riêng cho nhà hàng", "Khắc phục việc nhà hàng xếp sau điểm tham quan"],
  ["map", "Planner ràng buộc khoảng cách", "Tránh ghép điểm quá xa chỗ ở"],
  ["chat", "Phân tích cảm xúc tiếng Việt", "Khai thác nội dung đánh giá ngoài số sao"]], 7.3, 2.28, 5.45, 0.9);
strip(s, "alert", "**Hạn chế:** dữ liệu còn nhỏ và lệch tích cực; mô hình phụ thuộc nhiều vào độ phổ biến; thiếu dữ liệu giá; dữ liệu người dùng VivuGo mới bắt đầu thu.", 5.98, true);

// ================================================================ 20. Cảm ơn
s = pres.addSlide({ masterName: "END", sectionTitle: "Kết luận" });
s.addImage({ path: ASSET("logo"), x: 5.77, y: 0.62, w: 1.8, h: 1.097 });
s.addText("Cảm ơn thầy cô và các bạn đã lắng nghe", { placeholder: "title" });
txt(s, "Hỏi & đáp  ·  Demo trực tiếp", { x: 0.6, y: 3.12, w: 12.13, h: 0.4, fontSize: 19, color: EYEBROW, align: "center" });
[["globe", "4 giao diện", "web · quản trị · đối tác · di động"], ["spark", "AI Planner", "chỉ dùng địa điểm có thật"], ["chart", "ROC-AUC 0,892", "mô hình gợi ý tự huấn luyện"], ["check", "602 · 156 · 22", "ca kiểm thử đạt"]].forEach(([ic, h, b], i) => {
  const x = 1.12 + i * 2.8;
  card(s, x, 4.0, 2.65, 1.7);
  icon(s, ic, x + 1.04, 4.18, 0.56, BLUE);
  txt(s, h, { x, y: 4.9, w: 2.65, h: 0.3, fontSize: 15, bold: true, color: NAVY, align: "center" });
  txt(s, b, { x: x + 0.05, y: 5.27, w: 2.55, h: 0.28, fontSize: 11.5, color: MUTED, align: "center" });
});
txt(s, "Nhóm thực hiện: Lê Nhật Huy · Trần Kim Thịnh · Nguyễn Thị Thùy Tiến   |   GVHD: ThS. Lê Đình Nguyên", { x: 0.6, y: 6.05, w: 12.13, h: 0.3, fontSize: 13, color: MUTED, align: "center" });

(async () => {
  const out = path.join(HERE, "Slide-DACN2-VivuGo.pptx");
  await pres.writeFile({ fileName: out });
  if (process.env.APPLY_THEME) {
    const { applyTheme } = require(process.env.APPLY_THEME);
    await applyTheme(out, THEME);
  }
  console.log("slides:", pres._slides.length, out);
})();
