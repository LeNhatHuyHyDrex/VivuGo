# -*- coding: utf-8 -*-
"""Kiến trúc, ERD, lớp, hoạt động, pipeline, triển khai (engine diagram.js)."""

BLUE = dict(fill="#E3F2FD", stroke="#1565C0")
GREEN = dict(fill="#E8F5E9", stroke="#2E7D32")
ORANGE = dict(fill="#FFF3E0", stroke="#EF6C00")
PURPLE = dict(fill="#F3E5F5", stroke="#7B1FA2")
YELLOW = dict(fill="#FFF8E1", stroke="#C79100")
GREY = dict(fill="#F5F5F5", stroke="#616161")


def box(id, text, x, y, w, h, style=None, **k):
    d = dict(id=id, text=text, x=x, y=y, w=w, h=h, shape=k.pop("shape", "box"), **k)
    if style:
        d["style"] = style
    return d


def e(a, b, **k):
    return dict(from_=a, to=b, **k)


# ---------------------------------------------------------------- kiến trúc
def kien_truc():
    n, ed = [], []
    n.append(box("gc", "Tầng giao diện", 10, 10, 940, 150, shape="group"))
    clients = [("web", "Website khách hàng<br/><i>React 19 + Vite</i>"), ("adm", "Cổng quản trị<br/><i>Next.js 15</i>"),
               ("par", "Cổng đối tác<br/><i>Next.js 15</i>"), ("mob", "Ứng dụng di động<br/><i>Flutter</i>")]
    for i, (id, t) in enumerate(clients):
        n.append(box(id, t, 30 + i * 230, 55, 210, 86, BLUE))
    n.append(box("gb", "Tầng nghiệp vụ – Backend NestJS 11 (modular monolith, REST /v1)", 10, 225, 940, 545, shape="group"))
    mods = ["AuthModule / Profile<br/>xác thực, hồ sơ", "Catalog / Listing / Claim<br/>địa điểm, nguồn dữ liệu", "Booking / Payment<br/>đặt phòng, PayOS",
            "Restaurants<br/>nhà hàng, đặt bàn", "Trips / Community<br/>chuyến đi, chia sẻ", "Reviews / Interactions<br/>đánh giá, sự kiện",
            "<b>AiModule</b><br/>Planner, Chat, AiControl", "<b>Personalization</b><br/>Ranker, Profile, lý do", "News / Media<br/>tin tức, ảnh Cloudinary",
            "Notification<br/>thông báo, FCM", "Admin / Partners<br/>quản trị, đối tác", "Location<br/>bản đồ, thời tiết"]
    for i, t in enumerate(mods):
        r, c = divmod(i, 3)
        st = PURPLE if "AiModule" in t else YELLOW if "Personalization" in t else GREY
        n.append(box(f"m{i}", t, 30 + c * 305, 270 + r * 102, 285, 86, st, fs=19))
    n.append(box("prisma", "PrismaService – Prisma ORM 6", 300, 690, 360, 60, GREEN))
    n.append(box("db", "PostgreSQL 17<br/>Supabase (62 bảng)", 40, 840, 260, 120, GREEN, shape="db"))
    n.append(box("ml", "Pipeline học máy (Python, offline)<br/>xuất <b>ranker-v1.json</b>,<br/>item-neighbors-v1.json", 330, 840, 300, 120, YELLOW, fs=19))
    n.append(box("ge", "Dịch vụ bên ngoài", 660, 810, 290, 345, shape="group"))
    ext = ["Firebase Auth + FCM", "Cloudinary", "PayOS", "LLM (OpenAI-compatible)", "SerpApi / Google Maps", "Open-Meteo / WeatherAPI"]
    for i, t in enumerate(ext):
        n.append(box(f"x{i}", t, 675, 850 + i * 50, 260, 42, ORANGE, fs=18, pad=2))
    ed.append(e("web", "gb", arrow="filled", start=[480, 160], end=[480, 225], label="HTTPS · REST /v1 · Firebase ID token", ly=0))
    ed.append(e("prisma", "db", fromSide="bottom", toSide="top", fromOff=-120, toOff=0, label="SQL", labelPos=0.6))
    ed.append(e("ml", "m7", start=[480, 840], end=[480, 770], label="nạp JSON khi khởi động", lx=0))
    ed.append(e("gb", "ge", start=[805, 770], end=[805, 810], label="HTTPS", lx=50))
    return dict(width=960, height=1165, nodes=n, edges=ed)


# ---------------------------------------------------------------- ERD
def table(id, text, x, y, rows, w=290, fs=18):
    return dict(id=id, text=text, x=x, y=y, w=w, rows=rows, shape="table", fs=fs)


def rel(a, b, m1="1", m2="n", **k):
    return dict(from_=a, to=b, arrow="none", m1=m1, m2=m2, width=2.2, **k)


def erd_nguoi_dung():
    c1, c2, c3 = 20, 365, 710
    W = 270
    n = [
        table("users", "users", c1, 20, ["PK id : String", "firebase_uid : String", "email : String", "display_name : String", "primary_role : Enum", "status : Enum"], w=W),
        table("pref", "user_preferences", c1, 300, ["PK FK user_id : String", "travel_styles : String[]", "budget_level : String", "dietary : String[]"], w=W),
        table("fav", "favorites", c1, 540, ["PK FK user_id : String", "PK entity_type : String", "PK entity_id : String", "created_at : DateTime"], w=W),
        table("inter", "user_interactions", c2, 20, ["PK id : String", "FK user_id : String", "entity_type : String", "entity_id : String", "event : String", "surface : String", "model_version : String"], w=W),
        table("noti", "notifications", c2, 300, ["PK id : String", "FK user_id : String", "type : String", "channel : Enum", "status : Enum"], w=W),
        table("rev", "reviews", c2, 530, ["PK id : String", "FK user_id : String", "FK place_id : String", "FK restaurant_id", "FK accommodation_id", "rating : Int", "status : Enum"], w=W),
        table("places", "places", c3, 20, ["PK id : String", "name : String", "slug : String", "city : String", "category : String", "rating_avg : Decimal"], w=W),
        table("rest", "restaurants", c3, 300, ["PK id : String", "FK partner_id : String", "name : String", "city : String", "reservation_settings"], w=W),
    ]
    L = dict(m1y=-14, m2y=-14, m1x=0, m2x=0)
    ed = [
        rel("users", "pref", "1", "0..1", fromSide="bottom", toSide="top", m2x=26),
        rel("users", "fav", start=[20, 110], points=[[6, 110], [6, 620]], end=[20, 620], **L),
        rel("users", "inter", start=[290, 75], end=[365, 75], **L),
        rel("users", "noti", start=[290, 140], points=[[318, 140], [318, 370]], end=[365, 370], **L),
        rel("users", "rev", start=[290, 180], points=[[338, 180], [338, 600]], end=[365, 600], **L),
        rel("places", "rev", start=[710, 110], points=[[672, 110], [672, 620]], end=[635, 620], **L),
        rel("rest", "rev", start=[845, 450], points=[[845, 700]], end=[635, 700], m1x=16, m1y=0, m2x=0, m2y=-14),
    ]
    return dict(width=1000, height=780, nodes=n, edges=ed, efs=19)


def erd_dat_cho():
    c1, c2, c3 = 20, 365, 710
    W = 270
    n = [
        table("acc", "accommodations", c1, 20, ["PK id : String", "FK partner_id : String", "name : String", "bookability : Enum", "status : Enum"], w=W),
        table("rt", "room_types", c1, 250, ["PK id : String", "FK accommodation_id", "name : String", "base_price_minor", "total_units : Int"], w=W),
        table("inv", "room_inventory", c1, 480, ["PK id : String", "FK room_type_id", "stay_date : Date", "booked_units : Int", "held_units : Int"], w=W),
        table("bk", "bookings", c2, 20, ["PK id : String", "FK user_id : String", "FK accommodation_id", "booking_code : String", "status : Enum", "total_minor : BigInt", "expires_at : DateTime"], w=W),
        table("hold", "inventory_holds", c2, 310, ["PK id : String", "FK booking_id : String", "FK room_type_id", "units : Int", "expires_at : DateTime"], w=W),
        table("pay", "payments", c2, 550, ["PK id : String", "FK booking_id : String", "provider : Enum", "status : Enum", "amount_minor : BigInt", "provider_order_code"], w=W),
        table("rest", "restaurants", c3, 20, ["PK id : String", "name : String"], w=W),
        table("tr", "table_reservations", c3, 170, ["PK id : String", "FK restaurant_id", "FK user_id : String", "reserve_date : Date", "slot_time : String", "party_size : Int", "status : String"], w=W),
        table("trip", "trips", c3, 470, ["PK id : String", "FK owner_id : String", "title : String", "status : Enum", "visibility : Enum"], w=W),
        table("td", "trip_days", c3, 700, ["PK id : String", "FK trip_id : String", "day_index : Int"], w=W),
        table("ti", "trip_items", c2, 820, ["PK id : String", "FK trip_day_id", "FK place_id : String", "FK restaurant_id", "kind : Enum", "order_index : Int"], w=W),
    ]
    L = dict(m1y=-14, m2y=-14, m1x=0, m2x=0)
    ed = [
        rel("acc", "rt", fromSide="bottom", toSide="top"),
        rel("rt", "inv", fromSide="bottom", toSide="top"),
        rel("acc", "bk", start=[290, 100], end=[365, 100], **L),
        rel("rt", "hold", start=[290, 330], points=[[327, 330], [327, 390]], end=[365, 390], **L),
        rel("bk", "hold", fromSide="bottom", toSide="top"),
        rel("bk", "pay", start=[635, 120], points=[[672, 120], [672, 640]], end=[635, 640], **L),
        rel("rest", "tr", fromSide="bottom", toSide="top"),
        rel("trip", "td", fromSide="bottom", toSide="top"),
        rel("td", "ti", start=[710, 750], points=[[672, 750], [672, 900]], end=[635, 900], **L),
    ]
    return dict(width=1000, height=1010, nodes=n, edges=ed, efs=19)


# ---------------------------------------------------------------- lớp
def cls(id, name, x, y, attrs, methods, w=300, fs=19, stereo=None):
    rows = list(attrs) + (["---"] if attrs else []) + list(methods)
    title = (f"<span style='font-weight:normal;font-style:italic'>«{stereo}»</span><br/>" if stereo else "") + name
    return dict(id=id, text=title, x=x, y=y, w=w, rows=rows, shape="class", fs=fs)


def dep(a, b, label=None, **k):
    return dict(from_=a, to=b, arrow="open", label=label, **k)


def class_dat_cho():
    c1, c2, c3, W = 15, 370, 725, 265
    n = [
        cls("bc", "BookingController", c1, 20, [], ["+ create()", "+ availability()", "+ cancel()"], w=W, stereo="controller"),
        cls("pc", "PaymentController", c2, 20, [], ["+ create()", "+ sync()"], w=W, stereo="controller"),
        cls("rs", "RestaurantService", c3, 20, [], ["+ reserve()", "+ availability()", "+ cancelMine()", "+ decideReservation()"], w=W),
        cls("bs", "BookingService", c1, 280, ["- prisma : PrismaService"], ["+ create(input, key)", "+ availability()", "+ markPaid()", "+ confirm()", "+ requestCancel()", "+ expirePending()"], w=W),
        cls("ps", "PaymentService", c2, 280, ["- payos : PayOS client"], ["+ create(input, key)", "+ syncByBooking()", "+ reconcile()"], w=W),
        cls("ns", "NotificationService", c3, 300, [], ["+ notify()", "+ list()", "+ registerPushToken()"], w=W),
    ]
    ed = [
        dep("bc", "bs", fromSide="bottom", toSide="top"),
        dep("pc", "ps", fromSide="bottom", toSide="top"),
        dep("ps", "bs", "markPaid()", start=[370, 400], end=[280, 400], ly=-18, fs=17),
        dep("rs", "ns", "notify()", fromSide="bottom", toSide="top"),
        dep("bs", "ns", "notify()", fromSide="bottom", toSide="bottom", points=[[147, 640], [857, 640]], labelPos=0.5),
    ]
    return dict(width=1000, height=665, nodes=n, edges=ed,
                legend=dict(x=372, y=480, w=330, fs=17, html="Các service truy cập CSDL qua <b>PrismaService</b> (transaction, khóa tư vấn chống đặt trùng)."))


def class_ai():
    c1, c2, c3, W = 15, 360, 705, 280
    n = [
        cls("aic", "AiController", c1, 20, [], ["+ generate()", "+ chat()", "+ tool()"], w=W, stereo="controller"),
        cls("chat", "ChatService", c2, 20, [], ["+ chat(message, history)"], w=W),
        cls("pcon", "PersonalizationController", c3, 20, [], ["+ recommendations()", "+ modelCard()"], w=W, stereo="controller"),
        cls("plan", "PlannerService", c1, 250, [], ["+ generate(request, userId)", "- proposeWithLlm()"], w=W),
        cls("pser", "PersonalizationService", c3, 250, [], ["+ scoreItems(userId, items, ctx)", "+ personalized()"], w=W),
        cls("tool", "AiToolService", c1, 480, [], ["+ execute(tool, args)"], w=W),
        cls("ctrl", "AiControlService", c2, 480, [], ["+ callFeature(key, input)", "+ isFeatureEnabled()"], w=W),
        cls("prof", "Personalization<br/>ProfileService", c3, 480, [], ["+ get(userId)"], w=W),
        cls("inter", "InteractionService", c1, 700, [], ["+ recordFromClient()", "+ record()"], w=W),
        cls("rank", "RankerService", c3, 700, ["+ model : ranker-v1.json", "+ neighbours"], ["+ score(history, styles, item)"], w=W),
    ]
    ed = [
        dep("aic", "plan", fromSide="bottom", toSide="top"),
        dep("aic", "chat", start=[295, 55], end=[360, 55]),
        dep("plan", "tool", "catalog.search,\nweather.get", fromSide="bottom", toSide="top", fromOff=-50, toOff=-50),
        dep("plan", "ctrl", "gọi LLM", start=[295, 315], points=[[430, 315]], end=[430, 480], labelPos=0.7, lx=-44),
        dep("plan", "pser", "xếp hạng ứng viên", start=[295, 272], end=[705, 272], labelPos=0.55),
        dep("chat", "ctrl", fromSide="bottom", toSide="top", fromOff=110, toOff=110),
        dep("chat", "tool", start=[380, 90], points=[[380, 440], [235, 440]], end=[235, 480]),
        dep("pcon", "pser", fromSide="bottom", toSide="top"),
        dep("pser", "prof", fromSide="bottom", toSide="top"),
        dep("pser", "rank", fromSide="right", toSide="right", points=[[1000, 300], [1000, 760]]),
        dict(from_="prof", to="inter", arrow="open", dash=True, label="đọc sự kiện (user_interactions)",
             fromSide="bottom", fromOff=-80, toSide="top", points=[[765, 655], [155, 655]], labelPos=0.45),
    ]
    return dict(width=1015, height=850, nodes=n, edges=ed)


# ---------------------------------------------------------------- hoạt động (swimlane)
def lanes(names, widths, height, top=0):
    out, x = [], 0
    for i, (t, w) in enumerate(zip(names, widths)):
        out.append(dict(id=f"lane{i}", text="", x=x, y=top, w=w, h=height, shape="box", style=dict(fill="#FAFAFA" if i % 2 else "#FFFFFF", stroke="#9E9E9E", radius=0)))
        out.append(dict(id=f"lh{i}", text=t, x=x, y=top, w=w, h=50, shape="box", bold=True, style=dict(fill="#DCE8F7", stroke="#9E9E9E", radius=0)))
        x += w
    return out


def act(id, text, cx, y, w=230, h=72, style=None, shape="round", **k):
    return box(id, text, cx - w / 2, y, w, h, style or GREEN, shape=shape, **k)


def flow(a, b, label=None, **k):
    return dict(from_=a, to=b, arrow="filled", label=label, **k)


def activity_dat_phong():
    W = [260, 460, 240]
    L, M, R = 130, 260 + 230, 260 + 460 + 120
    n = lanes(["Du khách", "Hệ thống VivuGo", "PayOS"], W, 1250)
    n += [
        act("s", "", L, 70, w=36, h=36, shape="start"),
        act("a1", "Chọn chỗ ở, ngày,<br/>loại phòng", L, 130, w=230, h=80, style=BLUE),
        act("b1", "Kiểm tra phòng trống<br/>và báo giá", M, 130, w=300, h=80),
        act("d1", "Đã đăng nhập?", M, 250, w=250, h=96, shape="diamond", style=YELLOW),
        act("a2", "Đăng nhập<br/>Firebase", L, 258, w=200, h=80, style=BLUE),
        act("b2", "Kiểm tra lại trong transaction;<br/>tạo đơn PENDING_PAYMENT,<br/>giữ phòng 15 phút", M, 395, w=400, h=104),
        act("b3", "Tạo liên kết thanh toán", M, 545, w=330, h=64),
        act("c1", "Tạo yêu cầu,<br/>trả checkoutUrl / QR", R, 535, w=220, h=84, style=ORANGE),
        act("a3", "Thanh toán<br/>trên trang PayOS", L, 660, w=220, h=80, style=BLUE),
        act("c2", "Ghi nhận<br/>giao dịch", R, 660, w=200, h=80, style=ORANGE),
        act("d2", "Thanh toán trong<br/>thời hạn giữ?", M, 790, w=300, h=120, shape="diamond", style=YELLOW),
        act("b4", "expirePending():<br/>đơn EXPIRED,<br/>trả tồn kho", 260 + 112, 960, w=210, h=110),
        act("b5", "Đồng bộ trạng thái:<br/>payment SUCCESS,<br/>đơn PAID", 260 + 345, 960, w=220, h=110),
        act("b6", "Gửi FCM; confirm():<br/>đơn CONFIRMED", 260 + 345, 1100, w=220, h=80),
        act("e", "", 260 + 112, 1120, w=40, h=40, shape="end"),
    ]
    ed = [
        flow("s", "a1", fromSide="bottom", toSide="top"),
        flow("a1", "b1", fromSide="right", toSide="left"),
        flow("b1", "d1", fromSide="bottom", toSide="top"),
        flow("d1", "a2", "Chưa", fromSide="left", toSide="right"),
        flow("d1", "b2", "Rồi", fromSide="bottom", toSide="top", lx=26),
        flow("a2", "b2", fromSide="bottom", toSide="left", points=[[130, 447]]),
        flow("b2", "b3", fromSide="bottom", toSide="top"),
        flow("b3", "c1", fromSide="right", toSide="left", toOff=0),
        flow("c1", "a3", fromSide="bottom", toSide="right", points=[[840, 640], [300, 640], [300, 700]]),
        flow("a3", "c2", fromSide="bottom", toSide="bottom", points=[[130, 765], [840, 765]], label="thanh toán", labelPos=0.25),
        flow("c2", "d2", fromSide="left", toSide="right", points=[[720, 700], [720, 850]], end=[640, 850]),
        flow("d2", "b4", "Hết hạn", fromSide="left", toSide="top", points=[[372, 850]], labelPos=0.62, lx=-48),
        flow("d2", "b5", "Đã trả", fromSide="bottom", toSide="top", start=[490, 910], points=[[490, 935], [605, 935]], lx=0, labelPos=0.15),
        flow("b5", "b6", fromSide="bottom", toSide="top"),
        flow("b4", "e", fromSide="bottom", toSide="top"),
        flow("b6", "e", fromSide="left", toSide="right"),
    ]
    return dict(width=960, height=1250, nodes=n, edges=ed)


def activity_ai_planner():
    W = [250, 470, 240]
    L, M, R = 125, 250 + 235, 250 + 470 + 120
    n = lanes(["Du khách", "Backend NestJS", "LLM (qua registry)"], W, 1470)
    n += [
        act("s", "", L, 66, w=36, h=36, shape="start"),
        act("a1", "Nhập điểm đến,<br/>ngày, số khách,<br/>ngân sách, sở thích", L, 120, w=220, h=110, style=BLUE),
        act("b1", "validateRequest()", M, 140, w=300, h=64),
        act("b2", "catalog.search song song:<br/>PLACE, RESTAURANT,<br/>ACCOMMODATION; khử trùng lặp", M, 240, w=420, h=104),
        act("b3", "scoreItems(): xác suất LR<br/>× hệ số ngữ cảnh", M, 380, w=380, h=80, style=YELLOW),
        act("b4", "weather.get():<br/>dự báo từng ngày", M, 500, w=320, h=80),
        act("d1", "Có provider LLM<br/>và tính năng bật?", M, 615, w=330, h=120, shape="diamond", style=YELLOW),
        act("b5", "Gửi ứng viên đã mã hóa<br/>S1.., P1.., R1..", M, 775, w=340, h=80, style=PURPLE),
        act("c1", "Đề xuất JSON:<br/>chỗ ở, nhóm điểm,<br/>chủ đề từng ngày", R, 765, w=220, h=104, style=PURPLE),
        act("d2", "JSON hợp lệ?", M, 900, w=260, h=96, shape="diamond", style=YELLOW),
        act("b6", "Giữ các mã có<br/>trong danh sách", 250 + 350, 1040, w=220, h=80, style=PURPLE),
        act("b7", "Dự phòng (lỗi, quá<br/>hạn, JSON sai): xếp<br/>lịch tự động", 250 + 115, 1030, w=210, h=104, fs=18),
        act("b8", "pickLodging, assignDays,<br/>scheduleDay: giờ mở cửa,<br/>quãng đường, ngày mưa", M, 1170, w=400, h=104),
        act("b9", "Tính chi phí, sinh cảnh báo", M, 1310, w=380, h=64),
        act("a2", "Xem bản nháp,<br/>chỉnh sửa, lưu", L, 1300, w=210, h=84, style=BLUE),
        act("e", "", L, 1410, w=40, h=40, shape="end"),
    ]
    ed = [
        flow("s", "a1", fromSide="bottom", toSide="top"),
        flow("a1", "b1", fromSide="right", toSide="left", fromOff=-3),
        flow("b1", "b2", fromSide="bottom", toSide="top"),
        flow("b2", "b3", fromSide="bottom", toSide="top"),
        flow("b3", "b4", fromSide="bottom", toSide="top"),
        flow("b4", "d1", fromSide="bottom", toSide="top"),
        flow("d1", "b5", "Có", fromSide="bottom", toSide="top", lx=24),
        flow("b5", "c1", start=[655, 815], end=[730, 815]),
        flow("c1", "d2", fromSide="bottom", toSide="right", points=[[840, 948]]),
        flow("d2", "b6", "Có", fromSide="bottom", toSide="top", start=[485, 996], points=[[485, 1015], [600, 1015]], labelPos=0.15, lx=22),
        flow("d2", "b7", "Không", fromSide="left", toSide="top", points=[[365, 948]], labelPos=0.75, lx=-40),
        flow("d1", "b7", "Không", fromSide="left", toSide="left", points=[[262, 675], [262, 1080]], labelPos=0.1, ly=-16),
        flow("b6", "b8", fromSide="bottom", toSide="top", toOff=115),
        flow("b7", "b8", fromSide="bottom", toSide="top", toOff=-120),
        flow("b8", "b9", fromSide="bottom", toSide="top"),
        flow("b9", "a2", fromSide="left", toSide="right"),
        flow("a2", "e", fromSide="bottom", toSide="top"),
    ]
    return dict(width=960, height=1470, nodes=n, edges=ed)


# ---------------------------------------------------------------- pipeline ML
def pipeline():
    c1, c2 = 30, 520
    n = [
        box("g1", "① Dữ liệu (Python, offline)", 10, 10, 470, 790, shape="group"),
        box("g2", "② Mô hình và phục vụ", 500, 10, 450, 790, shape="group"),
        box("a", "Pha A – địa điểm<br/><i>SerpApi google_maps</i> (30 lượt)", c1, 60, 430, 80, BLUE),
        box("b", "Pha B – người đánh giá<br/><i>google_maps_reviews</i> (50 lượt)", c1, 175, 430, 80, BLUE),
        box("c", "Pha C – lịch sử từng người<br/><i>contributor_reviews</i> (123 lượt)", c1, 290, 430, 80, BLUE),
        box("d", "Ẩn danh sha256(SALT + id)<br/>items.csv, interactions.csv", c1, 405, 430, 80, BLUE),
        box("f", "features.py, dataset.py<br/>gán nhãn, 29 đặc trưng, chống rò rỉ", c1, 520, 430, 80, YELLOW),
        box("t", "train.py – Logistic Regression<br/>đối chứng Random, Popularity,<br/>ItemKNN, RF, HGB", c2, 60, 410, 104, YELLOW),
        box("v", "evaluate.py – Tầng A, Tầng B,<br/>leave-items-out, bootstrap CI 95%", c2, 200, 410, 80, YELLOW),
        box("x", "export.py – ranker-v1.json,<br/>item-neighbors-v1.json,<br/>parity-fixtures.json (45 ca)", c2, 315, 410, 104, YELLOW),
        box("s", "NestJS: FeatureBuilder + RankerService<br/>khớp Python ↔ TypeScript ≤ 1e-6", c2, 455, 410, 80, GREEN),
        box("u", "/v1/recommendations, AI Planner,<br/>sắp xếp for_you (web, di động)", c2, 570, 410, 80, GREEN),
        box("i", "user_interactions + khảo sát<br/>sở thích (dữ liệu R2)", c2, 690, 410, 80, GREEN),
    ]
    ed = [flow("a", "b", fromSide="bottom", toSide="top"), flow("b", "c", fromSide="bottom", toSide="top"),
          flow("c", "d", fromSide="bottom", toSide="top"), flow("d", "f", fromSide="bottom", toSide="top"),
          flow("f", "t", fromSide="right", toSide="left", points=[[490, 560], [490, 112]]),
          flow("t", "v", fromSide="bottom", toSide="top"), flow("v", "x", fromSide="bottom", toSide="top"),
          flow("x", "s", fromSide="bottom", toSide="top"), flow("s", "u", fromSide="bottom", toSide="top"),
          flow("u", "i", fromSide="bottom", toSide="top"),
          dict(from_="i", to="f", arrow="filled", dash=True, label="xuất R2, huấn luyện lại", fromSide="left", toSide="bottom",
               points=[[245, 730]], labelPos=0.35, ly=-18)]
    return dict(width=960, height=810, nodes=n, edges=ed)


# ---------------------------------------------------------------- triển khai
def trien_khai():
    n = [
        box("gu", "Người dùng", 10, 10, 940, 120, shape="group"),
        box("br", "Trình duyệt web", 150, 50, 260, 64, BLUE),
        box("ph", "Điện thoại Android<br/>(APK Flutter, bản release)", 560, 45, 300, 76, BLUE),
        box("gv", "Vercel – HTTPS, CDN", 10, 180, 560, 250, shape="group"),
        box("v1", "Website khách hàng<br/><i>vivugo.vercel.app</i>", 30, 225, 250, 84, GREY, fs=19),
        box("v2", "Cổng quản trị<br/><i>vivugo-admin</i>", 300, 225, 250, 84, GREY, fs=19),
        box("v3", "Cổng đối tác<br/><i>vivugo-partner</i>", 165, 330, 250, 84, GREY, fs=19),
        box("gs", "VPS Ubuntu 24.04", 610, 180, 340, 400, shape="group"),
        box("nx", "Caddy reverse proxy<br/>HTTPS tự động", 630, 225, 300, 80, ORANGE),
        box("be", "NestJS API (PM2)<br/>cổng nội bộ 3100", 630, 355, 300, 80, ORANGE),
        box("bk", "scripts/db-backup.sh<br/>(pg_dump, tùy chọn)", 630, 480, 300, 80, ORANGE, dash=True),
        box("db", "Supabase<br/>PostgreSQL 17<br/>(Singapore)", 120, 600, 260, 150, GREEN, shape="db"),
        box("ge", "Dịch vụ ngoài: Firebase Auth/FCM, Cloudinary, PayOS, LLM, SerpApi, Open-Meteo", 10, 800, 940, 70, YELLOW),
    ]
    ed = [
        flow("br", "gv", start=[280, 114], end=[280, 180]),
        flow("ph", "nx", start=[780, 121], end=[780, 225], label="REST /v1", labelPos=0.5),
        flow("gv", "nx", start=[570, 265], end=[630, 265]),
        flow("nx", "be", fromSide="bottom", toSide="top", label="reverse_proxy", lx=0),
        flow("be", "db", start=[630, 395], points=[[590, 395], [590, 655]], end=[380, 655], label="Prisma / pooler", labelPos=0.8),
        dict(from_="bk", to="db", arrow="filled", dash=True, start=[780, 560], points=[[780, 715]], end=[380, 715], label="sao lưu", labelPos=0.6),
        flow("be", "ge", start=[930, 395], points=[[942, 395]], end=[942, 800], label="HTTPS", labelPos=0.85, lx=-40),
    ]
    return dict(width=960, height=880, nodes=n, edges=ed,
                legend=dict(x=30, y=445, w=520, fs=18, html="Ba giao diện web gọi API qua HTTPS tới backend trên VPS;<br/>ứng dụng di động gọi trực tiếp REST /v1."))


SPECS = {
    "05-kien-truc-tong-the": kien_truc,
    "06-erd-nguoi-dung-catalog": erd_nguoi_dung,
    "07-erd-dat-cho-chuyen-di": erd_dat_cho,
    "08-class-dat-cho": class_dat_cho,
    "09-class-ai": class_ai,
    "10-activity-dat-phong": activity_dat_phong,
    "11-activity-ai-planner": activity_ai_planner,
    "18-pipeline-hoc-may": pipeline,
    "19-trien-khai": trien_khai,
}
