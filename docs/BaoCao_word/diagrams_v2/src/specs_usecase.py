# -*- coding: utf-8 -*-
"""Sơ đồ use case (engine diagram.js). Mỗi hàm trả về spec dict."""


def uc(id, text, x, y, w=360, h=62, fs=20):
    return dict(id=id, text=text, x=x, y=y, w=w, h=h, shape="ellipse", fs=fs)


def actor(id, text, x, y, w=150):
    return dict(id=id, text=text, x=x, y=y, w=w, shape="actor", fs=20)


def assoc(a, b, side="left", **k):
    return dict(from_=a, to=b, arrow="none", toSide=side, **k)


def include(a, b, **k):
    return dict(from_=a, to=b, arrow="open", dash=True, label="«include»", **k)


def extend(a, b, cond=None, **k):
    return dict(from_=a, to=b, arrow="open", dash=True, label="«extend»" + (f"\n[{cond}]" if cond else ""), **k)


def usecase_tong_quat_du_khach():
    nodes = [dict(id="sys", text="Hệ thống VivuGo – phân hệ khách du lịch", x=215, y=10, w=530, h=1150, shape="group", align="center")]
    guest = ["Khám phá, tìm kiếm địa điểm", "Xem bản đồ và thời tiết", "Xem tin tức, cộng đồng", "Xem gợi ý “Dành cho bạn”", "Đăng ký / đăng nhập"]
    member = ["Đặt phòng, xem và hủy đơn", "Thanh toán qua PayOS", "Đặt bàn nhà hàng", "Lập lịch trình bằng AI", "Trò chuyện với trợ lý AI",
              "Khảo sát sở thích", "Lưu, sửa, chia sẻ chuyến đi", "Yêu thích và viết đánh giá", "Nhận thông báo đẩy"]
    y = 70
    for i, t in enumerate(guest):
        nodes.append(uc(f"g{i}", t, 330, y, w=340)); y += 76
    y += 20
    for i, t in enumerate(member):
        nodes.append(uc(f"m{i}", t, 330, y, w=340)); y += 76
    nodes += [actor("guest", "Khách vãng lai", 25, 190), actor("tourist", "Du khách<br/>(thành viên)", 25, 690),
              actor("payos", "PayOS", 790, 440), actor("llm", "Mô hình<br/>ngôn ngữ (LLM)", 770, 760, w=190)]
    edges = [assoc("guest", f"g{i}") for i in range(len(guest))]
    edges += [assoc("tourist", f"m{i}") for i in range(len(member))]
    edges += [dict(from_="tourist", to="guest", arrow="hollow", start=[100, 690], end=[100, 330])]
    edges += [assoc("payos", "m1", side="right"), assoc("llm", "m3", side="right"), assoc("llm", "m4", side="right")]
    return dict(width=960, height=1170, nodes=nodes, edges=edges)


def usecase_tong_quat_quan_tri():
    nodes = [dict(id="sys", text="Hệ thống VivuGo – phân hệ đối tác và quản trị", x=165, y=10, w=640, h=920, shape="group", align="center")]
    partner = ["Đăng ký đối tác,<br/>nhận quyền sở hữu cơ sở", "Quản lý cơ sở lưu trú,<br/>loại phòng, giá, lịch trống", "Quản lý nhà hàng<br/>và khung giờ",
               "Xem đơn đặt phòng<br/>của cơ sở", "Xác nhận / từ chối<br/>đặt bàn", "Đăng bài quảng bá"]
    admin = ["Duyệt đối tác<br/>và cơ sở", "Duyệt nội dung, ảnh,<br/>đánh giá", "Quản lý đơn,<br/>đối soát thanh toán", "Quản lý người dùng<br/>và vai trò",
             "Quản lý tin tức,<br/>nội dung nổi bật"]
    owner = ["Quản trị trung tâm AI<br/>(provider, prompt, tính năng)", "Quản lý mô hình gợi ý<br/>(bật/tắt, chỉ số)", "Cấp / thu hồi<br/>vai trò quản trị"]
    for i, t in enumerate(partner):
        nodes.append(uc(f"p{i}", t, 185, 70 + i * 140, w=290, h=84))
    for i, t in enumerate(admin):
        nodes.append(uc(f"a{i}", t, 495, 70 + i * 100, w=290, h=84))
    for i, t in enumerate(owner):
        nodes.append(uc(f"o{i}", t, 495, 600 + i * 108, w=290, h=84))
    nodes += [actor("partner", "Đối tác", 10, 360, w=140), actor("admin", "Quản trị viên", 815, 200, w=145),
              actor("owner", "Chủ hệ thống<br/>(OWNER)", 815, 700, w=145)]
    edges = [assoc("partner", f"p{i}") for i in range(len(partner))]
    edges += [assoc("admin", f"a{i}", side="right") for i in range(len(admin))]
    edges += [assoc("owner", f"o{i}", side="right") for i in range(len(owner))]
    edges += [dict(from_="owner", to="admin", arrow="hollow", start=[887, 700], end=[887, 345])]
    return dict(width=960, height=940, nodes=nodes, edges=edges,
                legend=dict(x=170, y=945, w=640, fs=17, html=""))


def usecase_dat_phong():
    c1, c2 = 180, 530
    nodes = [dict(id="sys", text="Hệ thống VivuGo – đặt phòng, thanh toán, đặt bàn", x=160, y=10, w=665, h=1010, shape="group", align="center")]
    nodes += [
        uc("login", "Đăng nhập", c2, 70, w=270),
        uc("create", "Tạo đơn đặt phòng", c1, 170, w=300),
        uc("avail", "Kiểm tra phòng trống", c2, 170, w=270),
        uc("hold", "Giữ phòng 15 phút", c2, 270, w=270),
        uc("pay", "Thanh toán PayOS", c1, 380, w=300),
        uc("link", "Tạo liên kết<br/>thanh toán", c2, 370, w=270, h=80),
        uc("sync", "Đồng bộ trạng thái<br/>PayOS", c2, 490, w=270, h=80),
        uc("view", "Xem đơn và<br/>dòng thời gian", c1, 560, w=300, h=80),
        uc("cancel", "Hủy / yêu cầu<br/>hủy đơn", c1, 720, w=300, h=80),
        uc("pview", "Xem đơn phòng<br/>của cơ sở", c2, 640, w=270, h=80),
        uc("table", "Đặt bàn nhà hàng", c1, 880, w=300),
        uc("slot", "Kiểm tra khung giờ<br/>còn chỗ", c2, 770, w=270, h=80),
        uc("decide", "Xác nhận / từ chối<br/>đặt bàn", c2, 900, w=270, h=80),
        actor("tourist", "Du khách", 15, 470, w=140), actor("payos", "PayOS", 850, 390, w=110), actor("partner", "Đối tác", 850, 760, w=110),
    ]
    edges = [assoc("tourist", n) for n in ["create", "pay", "view", "cancel", "table"]]
    edges += [assoc("payos", "link", side="right"), assoc("payos", "sync", side="right"), assoc("partner", "pview", side="right"), assoc("partner", "decide", side="right")]
    edges += [include("create", "login", labelPos=0.45), include("create", "avail"), include("create", "hold", labelPos=0.55),
              include("pay", "link"), extend("sync", "pay", "sau khi quay về", labelPos=0.45),
              extend("cancel", "view", "khi đơn còn hủy được", fromSide="top", toSide="bottom"),
              include("table", "slot", labelPos=0.55)]
    return dict(width=960, height=1030, nodes=nodes, edges=edges)


def usecase_ai():
    c1, c2 = 175, 565
    nodes = [dict(id="sys", text="Hệ thống VivuGo – nhóm chức năng AI", x=160, y=10, w=655, h=1060, shape="group", align="center")]
    nodes += [
        uc("chat", "Trò chuyện với<br/>trợ lý AI", c1, 70, w=270, h=80),
        uc("callllm", "Gọi LLM qua<br/>AiControlService", c2, 70, w=235, h=80),
        uc("plan", "Lập lịch trình<br/>bằng AI", c1, 230, w=270, h=80),
        uc("search", "Tìm ứng viên<br/>từ catalog", c2, 230, w=235, h=80),
        uc("rank", "Xếp hạng<br/>cá nhân hóa", c2, 420, w=235, h=80),
        uc("foryou", "Xem gợi ý<br/>“Dành cho bạn”", c1, 390, w=270, h=80),
        uc("alt", "Gợi ý địa điểm<br/>thay thế", c1, 520, w=270, h=80),
        uc("survey", "Khảo sát sở thích", c1, 650, w=270),
        uc("pref", "Cập nhật sở thích<br/>du lịch", c1, 760, w=270, h=80),
        uc("prov", "Quản lý, thử<br/>nhà cung cấp LLM", c2, 600, w=235, h=80),
        uc("feat", "Bật / tắt<br/>tính năng AI", c2, 710, w=235, h=80),
        uc("prompt", "Cấu hình prompt,<br/>model, giới hạn", c2, 820, w=235, h=80),
        uc("model", "Xem mô hình gợi ý<br/>và chỉ số", c2, 930, w=235, h=80),
        actor("tourist", "Du khách", 15, 360, w=140), actor("llm", "Mô hình<br/>ngôn ngữ (LLM)", 820, 50, w=160),
        actor("owner", "Chủ hệ thống<br/>(OWNER)", 820, 720, w=160),
    ]
    edges = [assoc("tourist", n) for n in ["chat", "plan", "foryou", "alt", "survey", "pref"]]
    edges += [assoc("llm", "callllm", side="right")] + [assoc("owner", n, side="right") for n in ["prov", "feat", "prompt", "model"]]
    edges += [extend("callllm", "chat", None, fromSide="left", toSide="right"),
              extend("callllm", "plan", None, fromSide="left", labelPos=0.78, ly=-4, lx=-46),
              include("chat", "search", fromSide="right", labelPos=0.8, lx=44),
              include("plan", "search", fromSide="right", toSide="left"),
              include("plan", "rank", fromSide="right", labelPos=0.5, lx=-6),
              include("foryou", "rank", fromSide="right", labelPos=0.5, ly=-14),
              include("alt", "rank", fromSide="right", labelPos=0.5, ly=14)]
    return dict(width=985, height=1080, nodes=nodes, edges=edges)


SPECS = {
    "01-usecase-du-khach": usecase_tong_quat_du_khach,
    "02-usecase-doi-tac-quan-tri": usecase_tong_quat_quan_tri,
    "03-usecase-dat-phong": usecase_dat_phong,
    "04-usecase-ai": usecase_ai,
}
