# -*- coding: utf-8 -*-
"""Dựng lại báo cáo DACN2 thành 3 chương từ bản gốc (giữ bìa, mục lục, danh mục, ảnh chụp màn hình).

Chạy:  python build_report.py
Đầu vào: Bao-cao-DACN2-VivuGo.docx (bản gốc), diagrams_v2/png/*.png, ml/reports/metrics.json,
         diagrams_v2/realtest/*.json (kết quả kiểm thử thực tế trên server production).
Đầu ra:  Bao-cao-DACN2-VivuGo-3chuong.docx (sau đó mở bằng Word để cập nhật mục lục/danh mục, xem update_fields.ps1).
"""
import copy
import io
import json
import re
from pathlib import Path

import docx
from docx.enum.text import WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Emu
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
SRC = HERE / "Bao-cao-DACN2-VivuGo.docx"
OUT = HERE / "Bao-cao-DACN2-VivuGo-3chuong.docx"
PNG = HERE / "diagrams_v2" / "png"
REAL = HERE / "diagrams_v2" / "realtest"
M = json.loads((ROOT / "ml/reports/metrics.json").read_text(encoding="utf-8"))
MODEL = json.loads((ROOT / "backend/src/personalization/models/ranker-v1.json").read_text(encoding="utf-8"))
RT = json.loads((REAL / "realtest.json").read_text(encoding="utf-8"))
ST = json.loads((REAL / "stats.json").read_text(encoding="utf-8"))
PL = json.loads((REAL / "planner2.json").read_text(encoding="utf-8"))

doc = docx.Document(str(SRC))
body = doc.element.body
children = list(body.iterchildren())


def text_of(e):
    return "".join(e.itertext())


# ------------------------------------------------------------------ ảnh chụp màn hình từ bản gốc
shots = {}
for i, e in enumerate(children):
    t = text_of(e)
    m = re.match(r"^Hình (\d+)\. (.*)$", t)
    if m and e.tag == qn("w:p") and i > 130:
        prev = children[i - 1]
        blip = prev.find(".//" + qn("a:blip"))
        ext = prev.find(".//" + qn("wp:extent"))
        if blip is not None:
            rid = blip.get(qn("r:embed"))
            shots[int(m.group(1))] = dict(blob=doc.part.related_parts[rid].blob, cx=int(ext.get("cx")), cy=int(ext.get("cy")), caption=m.group(2))

for e in children:
    if e.tag == qn("w:sdt") and "MỤC LỤC" in text_of(e)[:40]:
        first_p = e.find(".//" + qn("w:p"))
        ppr = first_p.find(qn("w:pPr"))
        if ppr is None:
            ppr = OxmlElement("w:pPr"); first_p.insert(0, ppr)
        if ppr.find(qn("w:pageBreakBefore")) is None:
            ppr.insert(1 if ppr.find(qn("w:pStyle")) is not None else 0, OxmlElement("w:pageBreakBefore"))
        break

# ------------------------------------------------------------------ xóa phần thân cũ (từ MỞ ĐẦU)
start = next(i for i, e in enumerate(children) if e.tag == qn("w:p") and text_of(e).strip().startswith("MỞ ĐẦU") and i > 100)
final_sect = body.find(qn("w:sectPr"))
for e in children[start:]:
    if e is not final_sect:
        body.remove(e)

# ------------------------------------------------------------------ helpers
counters = {"Hình": 0, "Bảng": 0}
chapter = {"n": 0}
bm = {"id": 900}


def _run(p, text, bold=False, italic=False, size=26):
    r = p.add_run(text)
    r.bold = bold or None
    r.italic = italic or None
    rpr = r._r.get_or_add_rPr()
    for tag in ("w:sz", "w:szCs"):
        el = OxmlElement(tag)
        el.set(qn("w:val"), str(size))
        rpr.append(el)
    return r


def rich(p, text, size=26):
    """**đậm** và *nghiêng* đơn giản."""
    for part in re.split(r"(\*\*[^*]+\*\*|\*[^*]+\*)", text):
        if not part:
            continue
        if part.startswith("**"):
            _run(p, part[2:-2], bold=True, size=size)
        elif part.startswith("*"):
            _run(p, part[1:-1], italic=True, size=size)
        else:
            _run(p, part, size=size)


def set_ppr(p, line=360, first=709, jc="both", before=None, after=None, keep_next=False):
    pf = p.paragraph_format
    ppr = p._p.get_or_add_pPr()
    if keep_next:
        ppr.append(OxmlElement("w:keepNext"))
    sp = OxmlElement("w:spacing")
    if before is not None:
        sp.set(qn("w:before"), str(before))
    if after is not None:
        sp.set(qn("w:after"), str(after))
    sp.set(qn("w:line"), str(line))
    sp.set(qn("w:lineRule"), "auto")
    ppr.append(sp)
    if first:
        ind = OxmlElement("w:ind")
        ind.set(qn("w:firstLine"), str(first))
        ppr.append(ind)
    if jc:
        j = OxmlElement("w:jc")
        j.set(qn("w:val"), jc)
        ppr.append(j)
    return pf


def P(text, first=709, jc="both"):
    p = doc.add_paragraph()
    set_ppr(p, first=first, jc=jc)
    rich(p, text)
    return p


def B(text, level=0):
    p = doc.add_paragraph(style="List Bullet")
    ppr = p._p.get_or_add_pPr()
    num = OxmlElement("w:numPr")
    il = OxmlElement("w:ilvl"); il.set(qn("w:val"), str(level))
    ni = OxmlElement("w:numId"); ni.set(qn("w:val"), "6")
    num.append(il); num.append(ni); ppr.append(num)
    set_ppr(p, first=0, jc="both")
    rich(p, text)
    return p


def bookmark(p):
    bm["id"] += 1
    s = OxmlElement("w:bookmarkStart"); s.set(qn("w:id"), str(bm["id"])); s.set(qn("w:name"), f"_Toc9{bm['id']:06d}")
    e = OxmlElement("w:bookmarkEnd"); e.set(qn("w:id"), str(bm["id"]))
    p._p.insert(1, s); p._p.append(e)


def H(level, text, page_break=False):
    p = doc.add_paragraph(style=f"Heading {level}")
    if page_break:
        r = p.add_run(); r.add_break(WD_BREAK.PAGE)
    if level == 1 and text.startswith("CHƯƠNG"):
        head, rest = text.split(".", 1)
        p.add_run(head + ".")
        r = p.add_run(); r._r.append(OxmlElement("w:tab"))
        p.add_run(rest.strip())
        chapter["n"] += 1
        counters["Hình"] = counters["Bảng"] = 0
    else:
        p.add_run(text)
    bookmark(p)
    return p


def field_run(p, instr, result):
    def r(tag, **attrs):
        run = OxmlElement("w:r")
        rpr = OxmlElement("w:rPr")
        for t in ("w:sz", "w:szCs"):
            el = OxmlElement(t); el.set(qn("w:val"), "24"); rpr.append(el)
        run.append(rpr)
        el = OxmlElement(tag)
        for k, v in attrs.items():
            el.set(qn(k), v)
        run.append(el)
        p._p.append(run)
        return el
    r("w:fldChar", **{"w:fldCharType": "begin"})
    it = r("w:instrText"); it.set("{http://www.w3.org/XML/1998/namespace}space", "preserve"); it.text = instr
    r("w:fldChar", **{"w:fldCharType": "separate"})
    t = r("w:t"); t.text = result
    r("w:fldChar", **{"w:fldCharType": "end"})


def caption(kind, text):
    counters[kind] += 1
    n = counters[kind]
    p = doc.add_paragraph(style="Caption")
    ppr = p._p.get_or_add_pPr()
    if kind == "Bảng":
        ppr.append(OxmlElement("w:keepNext"))
    j = OxmlElement("w:jc"); j.set(qn("w:val"), "center"); ppr.append(j)
    _run(p, f"{kind} {chapter['n']}.", size=24)
    field_run(p, f" SEQ {kind} \\* ARABIC{' \\r 1' if n == 1 else ''} ", str(n))
    _run(p, f". {text}", size=24)
    bookmark(p)
    return f"{kind} {chapter['n']}.{n}"


def picture(path_or_blob, width_cm=16.0, max_h_cm=21.5, cx=None, cy=None):
    p = doc.add_paragraph()
    set_ppr(p, first=0, jc="center", keep_next=True, before=120, after=0)
    r = p.add_run()
    if isinstance(path_or_blob, (bytes, bytearray)):
        stream = io.BytesIO(path_or_blob)
        if cx:
            r.add_picture(stream, width=Emu(cx), height=Emu(cy))
            return p
    else:
        stream = str(path_or_blob)
    im = Image.open(stream if isinstance(stream, str) else io.BytesIO(path_or_blob))
    w, h = im.size
    wcm = width_cm
    if wcm * h / w > max_h_cm:
        wcm = max_h_cm * w / h
    if isinstance(stream, io.BytesIO):
        stream.seek(0)
    r.add_picture(stream, width=Cm(wcm))
    return p


def figure(name, text, width_cm=16.0, max_h_cm=21.5):
    picture(PNG / f"{name}.png", width_cm, max_h_cm)
    return caption("Hình", text)


def table(headers, rows, widths_cm, header_fill="D9E2F3", size=24, center_cols=()):
    t = doc.add_table(rows=1, cols=len(headers))
    t.style = doc.styles["Table Grid"]
    tblPr = t._tbl.tblPr
    jc = OxmlElement("w:jc"); jc.set(qn("w:val"), "center"); tblPr.append(jc)
    total = sum(widths_cm)

    def fill_cell(cell, text, bold=False, shade=None, center=False, w=None):
        tcPr = cell._tc.get_or_add_tcPr()
        tcw = OxmlElement("w:tcW"); tcw.set(qn("w:w"), str(int(w / 2.54 * 1440))); tcw.set(qn("w:type"), "dxa"); tcPr.append(tcw)
        if shade:
            sh = OxmlElement("w:shd"); sh.set(qn("w:val"), "clear"); sh.set(qn("w:color"), "auto"); sh.set(qn("w:fill"), shade); tcPr.append(sh)
        cell.paragraphs[0]._p.getparent().remove(cell.paragraphs[0]._p)
        for k, line in enumerate(str(text).split("\n")):
            p = cell.add_paragraph()
            set_ppr(p, line=276, first=0, jc="center" if center else "left", before=40, after=40)
            if bold:
                _run(p, line, bold=True, size=size)
            else:
                rich(p, line, size=size)

    for i, h in enumerate(headers):
        fill_cell(t.rows[0].cells[i], h, bold=True, shade=header_fill, center=True, w=widths_cm[i])
    trPr = t.rows[0]._tr.get_or_add_trPr(); trPr.append(OxmlElement("w:tblHeader"))
    for row in rows:
        cells = t.add_row().cells
        for i, v in enumerate(row):
            fill_cell(cells[i], v, center=i in center_cols, w=widths_cm[i])
    grid = t._tbl.tblGrid
    for i, gc in enumerate(grid.findall(qn("w:gridCol"))):
        gc.set(qn("w:w"), str(int(widths_cm[i] / 2.54 * 1440)))
    sp = doc.add_paragraph(); set_ppr(sp, line=240, first=0, jc=None, before=0, after=60)
    return t


def fmt(x, d=3):
    return f"{x:.{d}f}".replace(".", ",")


def ci(v, d=3):
    return f"{fmt(v['value'], d)} [{fmt(v['ci95'][0], d)}; {fmt(v['ci95'][1], d)}]"


def tm(tier, model):
    return M["tiers"][tier]["all"]["models"][model]


# ================================================================== MỞ ĐẦU
H(1, "MỞ ĐẦU")
H(2, "1. Lý do chọn đề tài")
P("Đà Nẵng, Hội An và Huế là cụm điểm đến có lượng khách nội địa và quốc tế lớn ở miền Trung. Khi chuẩn bị một chuyến đi, du khách thường phải mở nhiều ứng dụng khác nhau: bản đồ để tìm địa điểm, trang đặt phòng để xem chỗ ở, mạng xã hội để đọc trải nghiệm và ghi chú cá nhân để tự sắp lịch trình. Thông tin rời rạc, khó so sánh, và phần lớn danh sách gợi ý chỉ xếp theo độ phổ biến nên không phản ánh sở thích riêng của từng người.")
P("Các mô hình ngôn ngữ lớn hiện nay có thể viết lịch trình rất nhanh, nhưng nếu dùng trực tiếp thì dễ bịa ra địa điểm, giá hoặc giờ mở cửa không có thật. Vì vậy nhóm chọn hướng kết hợp hai lớp trí tuệ nhân tạo: một lớp dùng mô hình ngôn ngữ qua API để hiểu yêu cầu và đề xuất cách nhóm điểm đến, và một lớp mô hình học máy do nhóm tự huấn luyện để chấm điểm mức độ phù hợp của từng địa điểm có thật với từng người dùng. Kết quả cuối cùng luôn được backend kiểm soát và giải thích được.")
H(2, "2. Mục tiêu của đồ án")
B("Xây dựng nền tảng VivuGo gồm website cho khách du lịch, ứng dụng di động Flutter, cổng đối tác và cổng quản trị, dùng chung một backend REST.")
B("Cung cấp các chức năng khám phá địa điểm, xem chi tiết, đặt phòng có thanh toán PayOS, đặt bàn nhà hàng, quản lý chuyến đi, tin tức và cộng đồng.")
B("Xây dựng AI Travel Planner chỉ chọn địa điểm có thật trong hệ thống, có cơ chế dự phòng khi mô hình ngôn ngữ lỗi.")
B("Thu thập dữ liệu thật, huấn luyện và đánh giá mô hình Logistic Regression xếp hạng địa điểm, so sánh với các phương pháp cơ sở bằng các chỉ số Accuracy, Precision, Recall, F1, ROC-AUC, HitRate@K và NDCG@K.")
B("Tích hợp mô hình vào backend để tạo điểm phù hợp và lý do đề xuất trên cả web và di động, đồng thời kiểm thử trên hệ thống thật.")
H(2, "3. Đối tượng và phạm vi nghiên cứu")
P("Đối tượng nghiên cứu là bài toán cá nhân hóa xếp hạng địa điểm du lịch và việc tích hợp mô hình học máy vào một hệ thống phần mềm đa nền tảng. Người dùng hệ thống gồm khách vãng lai, du khách đã đăng ký, đối tác (chủ cơ sở lưu trú, nhà hàng) và quản trị viên.")
P("Phạm vi dữ liệu giới hạn trong ba khu vực Đà Nẵng, Hội An và Huế. Mô hình tự huấn luyện học từ lịch sử đánh giá công khai trên Google Maps đã được ẩn danh; mô hình không sinh ra địa điểm mới. Ứng dụng di động được kiểm thử trên Android; phiên bản iOS chưa nằm trong phạm vi đồ án.")
H(2, "4. Phương pháp thực hiện")
B("Khảo sát các ứng dụng du lịch hiện có, phân tích yêu cầu và mô hình hóa hệ thống bằng UML (use case, lớp, hoạt động, tuần tự, trạng thái) và ERD.")
B("Phát triển theo từng lát cắt chức năng nhỏ, mỗi lát có kiểm thử tự động (Jest cho backend, widget test cho Flutter, pytest cho pipeline học máy) và kiểm thử thủ công trên trình duyệt, điện thoại thật.")
B("Với phần học máy: viết đặc tả trước khi cài đặt, thu thập dữ liệu, xây dựng đặc trưng, huấn luyện, đánh giá có khoảng tin cậy bootstrap, rà soát rò rỉ dữ liệu, rồi mới xuất mô hình để tích hợp và kiểm thử trên hệ thống đang chạy.")
H(2, "5. Bố cục của báo cáo")
P("Ngoài phần Mở đầu và Kết luận, báo cáo gồm ba chương. **Chương 1** trình bày cơ sở lý thuyết và công nghệ sử dụng. **Chương 2** phân tích và thiết kế hệ thống. **Chương 3** trình bày quá trình triển khai, gồm hai phần chính: xây dựng phần trí tuệ nhân tạo (AI Planner và mô hình xếp hạng tự huấn luyện, kèm đánh giá độ chính xác và kiểm thử thực tế) và xây dựng website, ứng dụng di động, sau đó là kiểm thử và triển khai hệ thống.")

# ================================================================== CHƯƠNG 1
H(1, "CHƯƠNG 1. CƠ SỞ LÝ THUYẾT VÀ CÔNG NGHỆ SỬ DỤNG", page_break=True)
H(2, "1.1. Tổng quan về hệ gợi ý trong du lịch")
P("Hệ gợi ý (recommender system) là hệ thống dự đoán mức độ quan tâm của người dùng đối với các đối tượng (sản phẩm, bài viết, địa điểm) để đưa ra danh sách phù hợp nhất. Ba hướng tiếp cận phổ biến gồm: lọc theo nội dung (content-based) dựa trên thuộc tính của đối tượng và hồ sơ sở thích; lọc cộng tác (collaborative filtering) dựa trên hành vi của những người dùng tương tự; và phương pháp lai kết hợp cả hai.")
P("Trong du lịch, dữ liệu tương tác thường thưa: một người chỉ đến một thành phố vài lần và mỗi lần ghé thăm số ít địa điểm. Vì vậy các phương pháp thuần cộng tác thường kém hiệu quả, còn mô hình học trên đặc trưng (feature-based) có thể tận dụng cả thuộc tính địa điểm, hồ sơ người dùng và tín hiệu cộng tác ở dạng một đặc trưng. VivuGo chọn hướng này và đóng gói bài toán dưới dạng xếp hạng điểm (pointwise learning to rank): với mỗi cặp người dùng – địa điểm, mô hình dự đoán xác suất người dùng có trải nghiệm tích cực với địa điểm đó, rồi sắp xếp ứng viên theo xác suất.")
H(2, "1.2. Hồi quy Logistic (Logistic Regression)")
P("Hồi quy Logistic là mô hình phân loại nhị phân tuyến tính. Với vector đặc trưng x đã chuẩn hóa, mô hình tính xác suất p = σ(w·x + b), trong đó σ(z) = 1 / (1 + e^(−z)) là hàm sigmoid, w là vector trọng số và b là hệ số chặn. Tham số được học bằng cách tối thiểu hóa hàm mất mát log-loss có thêm thành phần điều chuẩn L2; siêu tham số C trong scikit-learn là nghịch đảo của cường độ điều chuẩn (C càng lớn thì điều chuẩn càng yếu).")
P("Nhóm chọn Logistic Regression vì bốn lý do: mô hình nhẹ, phù hợp tập dữ liệu nhỏ; trọng số có thể giải thích, từ đó sinh ra lý do đề xuất; việc suy luận chỉ là một phép nhân vô hướng nên có thể cài đặt lại chính xác bằng TypeScript trong backend mà không cần máy chủ Python; và đây là mô hình đã thống nhất trong đề cương. Random Forest và Gradient Boosting được dùng làm mô hình đối chiếu.")
H(2, "1.3. Các chỉ số đánh giá độ chính xác")
P("**Chỉ số phân loại.** Gọi TP, FP, TN, FN lần lượt là số cặp dương dự đoán đúng, âm bị dự đoán thành dương, âm dự đoán đúng và dương bị bỏ sót. Khi đó Accuracy = (TP + TN) / (TP + TN + FP + FN) là tỉ lệ dự đoán đúng; Precision = TP / (TP + FP) cho biết trong các địa điểm mô hình cho là phù hợp có bao nhiêu thực sự phù hợp; Recall = TP / (TP + FN) cho biết mô hình tìm lại được bao nhiêu địa điểm phù hợp; F1 là trung bình điều hòa của Precision và Recall. ROC-AUC đo khả năng xếp cặp dương cao hơn cặp âm trên mọi ngưỡng, 0,5 tương ứng đoán ngẫu nhiên và 1 là hoàn hảo.")
P("**Chỉ số xếp hạng.** Mỗi lượt kiểm tra gồm một địa điểm dương bị giữ lại và 99 địa điểm âm được lấy mẫu trong cùng thành phố; mô hình xếp hạng 100 ứng viên này. Vì tập ứng viên lệch mạnh (1 dương/99 âm) nên chỉ số xếp hạng phản ánh trải nghiệm người dùng tốt hơn Accuracy:")
B("HitRate@K: tỉ lệ lượt kiểm tra mà địa điểm dương nằm trong K vị trí đầu. Khi chỉ có một địa điểm dương, Recall@K bằng HitRate@K và Precision@K bằng HitRate@K / K.")
B("NDCG@K: điểm có chiết khấu theo vị trí, bằng 1/log2(vị trí + 1) nếu địa điểm dương nằm trong top K; thưởng nhiều hơn khi đúng ở vị trí cao.")
B("MRR: trung bình nghịch đảo thứ hạng của địa điểm dương.")
P("Do số người dùng kiểm tra không lớn, mọi chỉ số đều được báo cáo kèm khoảng tin cậy 95% bằng phương pháp bootstrap lấy lại mẫu theo người dùng 1.000 lần. Hai mô hình chỉ được coi là khác biệt khi khoảng tin cậy của hiệu số không chứa 0.")
H(2, "1.4. Mô hình ngôn ngữ lớn và cơ chế grounding")
P("Mô hình ngôn ngữ lớn được dùng cho AI Travel Planner và trợ lý trò chuyện. Để tránh nội dung bịa đặt, backend áp dụng nguyên tắc grounding (“LLM đề xuất, backend quyết định”): chỉ cung cấp cho mô hình danh sách ứng viên có thật kèm mã tham chiếu, yêu cầu mô hình trả về đúng định dạng JSON chứa mã tham chiếu, sau đó backend kiểm tra lại từng mã, tự xếp giờ theo giờ mở cửa và khoảng cách. Nếu mô hình lỗi hoặc quá thời gian chờ, hệ thống dùng phương án dự phòng dựa trên luật thay vì trả về nội dung không kiểm chứng. Kết nối mô hình đi qua một bộ đăng ký nhà cung cấp (AI provider registry) tương thích chuẩn OpenAI; quản trị viên có thể đổi nhà cung cấp, mô hình, prompt, nhiệt độ và thời gian chờ ngay trong cổng quản trị.")
H(2, "1.5. Kiến trúc client – server và REST API")
P("Hệ thống theo kiến trúc client – server: bốn ứng dụng phía người dùng giao tiếp với một backend duy nhất qua REST API có tiền tố /v1, dữ liệu trao đổi dạng JSON qua HTTPS. Backend là nguồn sự thật cho dữ liệu, quyền truy cập, giá, tình trạng phòng, trạng thái thanh toán và kết quả xếp hạng; client không tự xác nhận các thông tin này.")
H(2, "1.6. NestJS, TypeScript và Prisma ORM")
P("NestJS (phiên bản 11) là framework Node.js viết bằng TypeScript, tổ chức mã theo module, controller và service với cơ chế tiêm phụ thuộc (dependency injection). Kiến trúc này phù hợp mô hình modular monolith của VivuGo với các module catalog, booking, payments, restaurants, trips, ai, personalization, interactions, reviews, news, media, notifications, partners, listings, claims và admin. Prisma 6 được dùng làm ORM: lược đồ dữ liệu khai báo trong schema.prisma, sinh kiểu TypeScript an toàn và quản lý migration.")
H(2, "1.7. PostgreSQL và Supabase")
P("PostgreSQL là hệ quản trị CSDL quan hệ mã nguồn mở, hỗ trợ giao dịch, khóa hàng và khóa tư vấn (advisory lock); VivuGo dùng khóa tư vấn để chống đặt trùng chỗ khi nhiều người cùng giữ phòng hoặc đặt bàn một khung giờ. CSDL được lưu trên Supabase (PostgreSQL 17, khu vực Singapore) với 63 bảng, truy cập qua connection pooler.")
H(2, "1.8. React, Vite và Next.js")
P("Website cho khách du lịch xây dựng bằng React 19 và Vite, viết bằng TypeScript, giao diện dùng SCSS module với hệ thống biến màu hỗ trợ chế độ sáng/tối. Cổng quản trị và cổng đối tác dùng Next.js 15 (App Router) cùng Tailwind CSS, phù hợp các màn hình dạng bảng, bộ lọc và biểu mẫu.")
H(2, "1.9. Flutter, Riverpod và go_router")
P("Ứng dụng di động được viết bằng Flutter, cho phép một mã nguồn chạy trên Android và iOS. Trạng thái được quản lý bằng Riverpod, điều hướng bằng go_router với thanh điều hướng 4 tab và nút AI ở giữa. Bản đồ dùng flutter_map với dữ liệu OpenStreetMap nên không phụ thuộc khóa API trả phí.")
H(2, "1.10. Firebase Authentication và Firebase Cloud Messaging")
P("Firebase Authentication quản lý đăng ký, đăng nhập bằng email/mật khẩu và Google. Client gửi ID token cho backend; backend xác minh token rồi ánh xạ sang tài khoản và vai trò nội bộ (USER, PARTNER, ADMIN, OWNER). Firebase Cloud Messaging gửi thông báo đẩy khi trạng thái đặt phòng, đặt bàn, hồ sơ đối tác hoặc bài chia sẻ chuyến đi thay đổi.")
H(2, "1.11. Các dịch vụ tích hợp")
B("Cloudinary: lưu trữ và tối ưu ảnh; ảnh do đối tác tải lên phải được quản trị viên duyệt trước khi công khai.")
B("PayOS: tạo liên kết thanh toán có chữ ký cho đơn đặt phòng; backend đồng bộ trạng thái thanh toán từ PayOS.")
B("SerpApi (Google Maps): khám phá địa điểm và thu thập dữ liệu đánh giá cho pipeline học máy.")
B("Open-Meteo và WeatherAPI: dữ liệu thời tiết, có cơ chế chuyển nhà cung cấp dự phòng.")
H(2, "1.12. Python, pandas và scikit-learn")
P("Pipeline học máy viết bằng Python 3.13 với pandas để xử lý dữ liệu, scikit-learn 1.6 để huấn luyện LogisticRegression, RandomForestClassifier, HistGradientBoostingClassifier và chuẩn hóa dữ liệu, matplotlib để vẽ biểu đồ đánh giá. Toàn bộ pipeline chạy trên CPU laptop trong khoảng " + fmt(M["runtime_seconds"] / 60, 1) + " phút với seed cố định (42) để tái lập kết quả.")

# ================================================================== CHƯƠNG 2
H(1, "CHƯƠNG 2. PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG", page_break=True)
H(2, "2.1. Phân tích yêu cầu")
P("**Mục đích hệ thống.** VivuGo gom các bước của một chuyến đi vào một nơi: tìm hiểu địa điểm, nhận gợi ý phù hợp, lập lịch trình, đặt chỗ ở và bàn ăn, thanh toán, chia sẻ trải nghiệm. Mọi thông tin hiển thị phải có nguồn rõ ràng; khi thiếu dữ liệu, hệ thống ghi “Chưa cập nhật” thay vì tự điền.")
P("**Đối tượng sử dụng.** Khách vãng lai xem và tìm kiếm địa điểm; du khách đã đăng ký dùng thêm các chức năng cá nhân; đối tác quản lý cơ sở lưu trú, nhà hàng và đơn đặt; quản trị viên kiểm duyệt nội dung, quản lý người dùng và đơn hàng; chủ hệ thống (OWNER) có thêm quyền quản trị AI, mô hình gợi ý và cấp, thu hồi vai trò quản trị.")
P("**Yêu cầu phi chức năng.** Giao diện đáp ứng trên điện thoại và máy tính, hỗ trợ chế độ sáng/tối; API danh sách phản hồi dưới 1 giây khi dữ liệu đã được đệm; dữ liệu đặt phòng nhất quán khi nhiều người thao tác cùng lúc; khóa bí mật chỉ nằm ở backend; mô hình gợi ý có thể tắt và quay về xếp hạng cơ sở bất kỳ lúc nào.")
H(3, "2.1.1. Biểu đồ Use Case tổng quát")
P("Do số lượng chức năng lớn, biểu đồ use case tổng quát được tách thành hai hình theo nhóm tác nhân để dễ đọc khi in. Hình 2.1 thể hiện phân hệ dành cho khách du lịch; du khách là thành viên kế thừa toàn bộ chức năng của khách vãng lai. Hai tác nhân hệ thống bên ngoài là PayOS (thanh toán) và mô hình ngôn ngữ lớn (lập lịch trình, trò chuyện).")
figure("01-usecase-du-khach", "Biểu đồ Use Case tổng quát – phân hệ khách du lịch")
P("Hình 2.2 thể hiện phân hệ đối tác và quản trị. Chủ hệ thống kế thừa quyền của quản trị viên và có thêm các chức năng quản trị AI, mô hình gợi ý và phân quyền.")
figure("02-usecase-doi-tac-quan-tri", "Biểu đồ Use Case tổng quát – phân hệ đối tác và quản trị")
H(3, "2.1.2. Phân rã chi tiết các Use Case")
P("Nhóm chức năng đặt phòng và đặt bàn liên quan đến tiền và tình trạng chỗ trống nên được tách riêng. Tạo đơn đặt phòng bao gồm (include) đăng nhập, kiểm tra phòng trống và giữ phòng 15 phút; đồng bộ trạng thái PayOS là phần mở rộng (extend) của thanh toán sau khi người dùng quay về ứng dụng. Đặt bàn không thu tiền và do đối tác xác nhận hoặc từ chối.")
figure("03-usecase-dat-phong", "Use Case phân rã chức năng đặt phòng, thanh toán và đặt bàn")
P("Nhóm chức năng AI gồm lập lịch trình, trò chuyện, gợi ý “Dành cho bạn”, gợi ý địa điểm thay thế và khảo sát sở thích. Ba chức năng gợi ý đều bao gồm bước xếp hạng cá nhân hóa bằng mô hình tự huấn luyện; việc gọi mô hình ngôn ngữ chỉ xảy ra khi có nhà cung cấp và tính năng đang bật.")
figure("04-usecase-ai", "Use Case phân rã nhóm chức năng trí tuệ nhân tạo")
H(3, "2.1.3. Đặc tả Use Case trọng tâm")
caption("Bảng", "Đặc tả Use Case “Đặt phòng và thanh toán”")
table(["Mục", "Nội dung"], [
    ["Tác nhân", "Du khách (chính), PayOS, Đối tác"],
    ["Tiền điều kiện", "Du khách đã đăng nhập; chỗ ở ở trạng thái có thể đặt (VIVUGO_BOOKABLE)"],
    ["Luồng chính", "1. Chọn chỗ ở, ngày nhận/trả phòng, số khách, loại phòng.\n2. Hệ thống kiểm tra phòng trống và báo giá.\n3. Du khách nhập thông tin liên hệ, bấm “Giữ phòng & đặt”.\n4. Hệ thống tạo đơn PENDING_PAYMENT, giữ chỗ trong tồn kho 15 phút.\n5. Hệ thống tạo liên kết PayOS, chuyển du khách sang trang thanh toán.\n6. Sau khi thanh toán, hệ thống đồng bộ trạng thái, chuyển đơn sang PAID và gửi thông báo.\n7. Đơn được xác nhận (CONFIRMED); đối tác theo dõi đơn của cơ sở."],
    ["Luồng phụ", "Hết hạn giữ phòng: tác vụ nền chuyển đơn sang EXPIRED, trả lại tồn kho, ẩn nút thanh toán. Du khách hủy đơn khi chưa thanh toán: đơn chuyển CANCELLED."],
    ["Hậu điều kiện", "Đơn và lịch sử trạng thái được lưu; tồn kho phòng phản ánh đúng số phòng đã giữ"],
], [3.5, 12.5])
caption("Bảng", "Đặc tả Use Case “Nhận gợi ý Dành cho bạn”")
table(["Mục", "Nội dung"], [
    ["Tác nhân", "Khách vãng lai, Du khách"],
    ["Luồng chính", "1. Người dùng mở trang chủ hoặc Khám phá, chọn thành phố.\n2. Hệ thống lấy ứng viên thật từ catalog, dựng hồ sơ người dùng từ lịch sử tương tác và sở thích khai báo.\n3. Mô hình tính xác suất phù hợp, nhân với hệ số ngữ cảnh (thời tiết, giờ mở cửa, khoảng cách).\n4. Trả về danh sách kèm “Phù hợp NN%” và tối đa 3 lý do.\n5. Client ghi nhận lượt hiển thị."],
    ["Luồng phụ", "Người dùng bấm “Không quan tâm”: thẻ bị ẩn và sự kiện được ghi lại. Người dùng chưa có lịch sử: hệ thống dùng hồ sơ trung tính và sở thích khai báo."],
    ["Ràng buộc", "Không hiển thị phần trăm hay lý do khi mô hình bị tắt; không đề xuất địa điểm ngoài catalog"],
], [3.5, 12.5])
H(2, "2.2. Kiến trúc tổng thể")
P("Hệ thống được tổ chức thành ba tầng. Tầng giao diện gồm website khách hàng, cổng quản trị, cổng đối tác và ứng dụng di động. Tầng nghiệp vụ là backend NestJS dạng modular monolith; hai module liên quan trực tiếp đến AI là AiModule (Planner, Chat, AiControl, AiTool) và PersonalizationModule (Ranker, Profile, sinh lý do). Tầng dữ liệu và tích hợp gồm PostgreSQL trên Supabase và các dịch vụ bên ngoài. Pipeline học máy chạy độc lập (offline); kết quả huấn luyện được xuất thành tệp JSON và nạp vào PersonalizationModule khi backend khởi động, nên khi phục vụ không cần máy chủ Python.")
figure("05-kien-truc-tong-the", "Kiến trúc tổng thể của hệ thống VivuGo")
H(2, "2.3. Thiết kế cơ sở dữ liệu")
P("CSDL gồm 63 bảng chia thành các nhóm: người dùng và phân quyền; catalog (địa điểm, nhà hàng, cơ sở lưu trú, nguồn dữ liệu, ảnh); đặt phòng (loại phòng, giá, tồn kho, giữ chỗ, đơn, thanh toán, hoàn tiền); đặt bàn; chuyến đi và cộng đồng; đánh giá; tin tức; thông báo; AI (nhà cung cấp, mô hình, prompt, nhật ký gọi); tương tác người dùng phục vụ học máy. Để in rõ, mô hình thực thể – liên kết các bảng cốt lõi được tách thành hai hình theo nhóm nghiệp vụ.")
figure("06-erd-nguoi-dung-catalog", "ERD nhóm người dùng, catalog, đánh giá và tương tác")
figure("07-erd-dat-cho-chuyen-di", "ERD nhóm đặt phòng, thanh toán, đặt bàn và chuyến đi")
caption("Bảng", "Từ điển dữ liệu rút gọn một số bảng chính")
table(["Bảng", "Vai trò", "Trường chính"], [
    ["users", "Tài khoản người dùng", "id, firebase_uid, email, display_name, primary_role, status"],
    ["user_preferences", "Sở thích khai báo", "user_id, travel_styles, budget_level, dietary"],
    ["places / restaurants", "Địa điểm, nhà hàng", "id, slug, name, category, city, lat, lng, rating_avg, rating_count, source"],
    ["accommodations", "Cơ sở lưu trú", "id, partner_id, status, bookability"],
    ["bookings", "Đơn đặt phòng", "id, booking_code, user_id, status, total_minor, expires_at"],
    ["payments", "Giao dịch thanh toán", "id, booking_id, provider, status, amount_minor"],
    ["table_reservations", "Đặt bàn", "id, restaurant_id, reserve_date, slot_time, party_size, status"],
    ["trips / trip_items", "Chuyến đi và điểm dừng", "id, owner_id, status, visibility; trip_day_id, place_id, order_index"],
    ["reviews", "Đánh giá", "id, user_id, place_id / restaurant_id / accommodation_id, rating, status"],
    ["user_interactions", "Sự kiện cho học máy", "id, user_id, entity_type, entity_id, event, surface, model_version"],
], [3.8, 3.7, 8.5])
H(2, "2.4. Biểu đồ lớp")
P("Biểu đồ lớp được tách thành hai nhóm. Nhóm đặt chỗ và thanh toán gồm BookingService, PaymentService (vòng đời đơn và đồng bộ PayOS), RestaurantService (đặt bàn) và NotificationService (thông báo đẩy).")
figure("08-class-dat-cho", "Biểu đồ lớp nhóm đặt chỗ, thanh toán và thông báo")
P("Nhóm AI và cá nhân hóa gồm PlannerService, ChatService điều phối mô hình ngôn ngữ thông qua AiControlService và gọi công cụ dữ liệu qua AiToolService; PersonalizationService, PersonalizationProfileService và RankerService chịu trách nhiệm chấm điểm gợi ý; InteractionService ghi nhận sự kiện làm dữ liệu cho hồ sơ người dùng.")
figure("09-class-ai", "Biểu đồ lớp nhóm AI và cá nhân hóa")
H(2, "2.5. Biểu đồ hoạt động")
H(3, "2.5.1. Hoạt động đặt phòng và thanh toán")
figure("10-activity-dat-phong", "Biểu đồ hoạt động đặt phòng và thanh toán PayOS")
H(3, "2.5.2. Hoạt động lập lịch trình bằng AI")
figure("11-activity-ai-planner", "Biểu đồ hoạt động lập lịch trình bằng AI", max_h_cm=21.5)
P("Điểm khác biệt của VivuGo là bước xếp hạng ứng viên bằng mô hình tự huấn luyện trước khi gửi cho mô hình ngôn ngữ. Nhờ vậy lịch trình ưu tiên các địa điểm hợp với người dùng, còn mô hình ngôn ngữ chỉ đề xuất cách nhóm điểm theo ngày; giờ giấc, quãng đường và chi phí đều do backend tính.")
H(2, "2.6. Biểu đồ tuần tự")
H(3, "2.6.1. Tuần tự lấy gợi ý cá nhân hóa")
figure("12-sequence-goi-y", "Biểu đồ tuần tự lấy gợi ý “Dành cho bạn”")
H(3, "2.6.2. Tuần tự đặt phòng và thanh toán")
figure("13-sequence-thanh-toan", "Biểu đồ tuần tự đặt phòng và thanh toán qua PayOS")
H(2, "2.7. Biểu đồ trạng thái")
P("Vòng đời đơn đặt phòng được kiểm soát trong BookingService: mỗi lần chuyển trạng thái đều kiểm tra bảng chuyển hợp lệ và ghi lại lịch sử. Đơn chờ thanh toán chỉ có thể sang PAID, EXPIRED hoặc CANCELLED.")
figure("14-state-booking", "Biểu đồ trạng thái đơn đặt phòng", width_cm=13)
P("Đơn đặt bàn không thu tiền; đối tác xác nhận hoặc từ chối (từ chối phải ghi lý do), du khách chỉ hủy được trước giờ đặt.")
figure("15-state-dat-ban", "Biểu đồ trạng thái đơn đặt bàn nhà hàng", width_cm=14)
H(2, "2.8. Thiết kế API và bảo mật")
P("Backend cung cấp khoảng 200 endpoint REST, nhóm theo module. Mọi yêu cầu cần đăng nhập đều gửi Firebase ID token trong header Authorization; backend xác minh token, đệm thông tin người dùng 30 giây và kiểm tra quyền theo ma trận RBAC trước khi xử lý.")
caption("Bảng", "Phân quyền theo vai trò")
table(["Vai trò", "Quyền chính"], [
    ["Khách vãng lai", "Xem catalog, tin tức, lịch trình mẫu, gợi ý nổi bật"],
    ["USER (du khách)", "Đặt phòng, đặt bàn, lập và lưu lịch trình, yêu thích, đánh giá, đăng bài, khảo sát sở thích"],
    ["PARTNER (đối tác)", "Quản lý cơ sở lưu trú, phòng, giá, lịch trống, nhà hàng, khung giờ; xem đơn phòng, xác nhận đặt bàn"],
    ["ADMIN", "Kiểm duyệt địa điểm, ảnh, bài viết, đánh giá; quản lý đơn, thanh toán, người dùng"],
    ["OWNER", "Toàn quyền ADMIN; quản trị AI, mô hình gợi ý; cấp và thu hồi vai trò quản trị"],
], [4, 12])
B("Khóa API của PayOS, Cloudinary, SerpApi và nhà cung cấp mô hình ngôn ngữ chỉ đọc từ biến môi trường ở backend.")
B("Giới hạn tần suất cho các endpoint ghi (ví dụ 300 sự kiện tương tác mỗi 5 phút cho một người dùng); nhật ký kiểm toán cho các thao tác quản trị.")
B("Đường dẫn chuyển hướng sau đăng nhập chỉ chấp nhận đường dẫn nội bộ để tránh open redirect.")
B("Dữ liệu đánh giá thu thập cho học máy được ẩn danh bằng hàm băm SHA-256 kèm chuỗi bí mật, không lưu tên, ảnh hay liên kết hồ sơ.")

# ================================================================== CHƯƠNG 3
H(1, "CHƯƠNG 3. TRIỂN KHAI", page_break=True)
P("Chương này trình bày kết quả hiện thực hệ thống theo thiết kế ở Chương 2. Phần 3.2 mô tả chi tiết cách xây dựng phần trí tuệ nhân tạo, gồm AI Travel Planner dùng mô hình ngôn ngữ và mô hình xếp hạng cá nhân hóa do nhóm tự huấn luyện, kèm đánh giá độ chính xác và kiểm thử thực tế trên hệ thống đang chạy. Phần 3.3 trình bày việc xây dựng website và ứng dụng di động. Cuối chương là kết quả kiểm thử và phương án triển khai.")
H(2, "3.1. Môi trường và cấu trúc mã nguồn")
caption("Bảng", "Cấu trúc mã nguồn")
table(["Thư mục", "Công nghệ", "Nội dung"], [
    ["backend/", "NestJS 11, Prisma 6", "API /v1, 26 module nghiệp vụ, migration và seed"],
    ["web/", "React 19, Vite, SCSS", "Website cho khách du lịch"],
    ["admin/", "Next.js 15, Tailwind CSS", "Cổng quản trị"],
    ["partner/", "Next.js 15, Tailwind CSS", "Cổng đối tác"],
    ["mobile/", "Flutter, Riverpod, go_router", "Ứng dụng di động Android"],
    ["ml/", "Python, pandas, scikit-learn", "Thu thập dữ liệu, huấn luyện, đánh giá, xuất mô hình"],
], [2.8, 5.2, 8])

# ------------------------------------------------------------------ 3.2 AI
H(2, "3.2. Xây dựng phần trí tuệ nhân tạo")
H(3, "3.2.1. Tổng quan hai lớp AI")
P("Phần AI của VivuGo gồm hai lớp có vai trò tách bạch. **Lớp thứ nhất** là mô hình ngôn ngữ lớn được gọi qua API (nhà cung cấp tương thích chuẩn OpenAI, cấu hình trong trung tâm AI). Lớp này dùng cho AI Travel Planner và trợ lý trò chuyện, nhiệm vụ là hiểu yêu cầu và đề xuất cách nhóm địa điểm; nó không được tự tạo địa điểm, giá hay giờ mở cửa. **Lớp thứ hai** là mô hình Logistic Regression do nhóm tự thu thập dữ liệu và huấn luyện, chấm điểm mức độ phù hợp của từng địa điểm có thật với từng người dùng. Lớp này được dùng ở bốn nơi: mục “Dành cho bạn”, sắp xếp “Phù hợp với bạn” trên trang Khám phá và Lưu trú, gợi ý địa điểm thay thế, và bước xếp hạng ứng viên trước khi gửi cho mô hình ngôn ngữ trong AI Planner.")
P("Hai lớp được nối với nhau trong backend: Planner luôn lấy ứng viên thật từ catalog, cho mô hình xếp hạng sắp thứ tự, rồi mới gửi danh sách đã mã hóa cho mô hình ngôn ngữ. Nếu mô hình ngôn ngữ không khả dụng, lịch trình vẫn được tạo bằng thuật toán xếp lịch dựa trên luật; nếu mô hình xếp hạng bị tắt trong cổng quản trị, danh sách quay về thứ tự catalog và không hiển thị phần trăm phù hợp.")
H(3, "3.2.2. AI Travel Planner")
P("Endpoint POST /v1/ai/planner/generate nhận điểm đến, ngày đi – ngày về, số khách, ngân sách, sở thích và phương tiện di chuyển. PlannerService.generate() xử lý theo các bước sau (Hình 2.11):")
B("**Kiểm tra đầu vào và giới hạn.** Lịch trình tối đa 14 ngày; số phòng ước tính bằng ⌈số khách / 2⌉; số đêm bằng số ngày − 1.")
B("**Lấy ứng viên thật.** Gọi công cụ catalog.search song song cho ba loại: địa điểm tham quan tối đa min(3 × số ngày + 3, 24), quán ăn tối đa min(2 × số ngày + 3, 16), chỗ ở tối đa 12. Kết quả gộp từ dữ liệu VivuGo và dữ liệu khám phá từ Google Maps, khử trùng lặp theo mã và theo tên đã bỏ dấu; bản ghi do VivuGo sở hữu (có đối tác) được ưu tiên.")
B("**Xếp hạng cá nhân hóa.** Gọi PersonalizationService.scoreItems() để sắp ứng viên theo điểm mô hình nhân hệ số ngữ cảnh (mục 3.2.3 và 3.2.7).")
B("**Thời tiết.** Lấy dự báo từng ngày tại tọa độ của ứng viên đầu tiên; ngày có xác suất mưa từ 60% trở lên được đánh dấu là ngày mưa để ưu tiên điểm trong nhà.")
B("**Gọi mô hình ngôn ngữ.** Backend gửi danh sách ứng viên dạng “S1/P1/R1 | tên | địa chỉ | tọa độ | rating | giá” và hợp đồng đầu ra cố định trong mã nguồn: chỉ trả về một đối tượng JSON gồm chỗ ở, và với mỗi ngày là chủ đề, một câu lý do, danh sách mã địa điểm và quán ăn. Prompt do quản trị viên chỉnh trong trung tâm AI nhưng hợp đồng JSON không đổi được, nên việc sửa prompt không làm hỏng bộ phân tích.")
B("**Kiểm tra đầu ra.** Backend trích JSON, chuyển từng mã về chỉ số trong danh sách; mã không tồn tại bị bỏ riêng lẻ mà không hủy cả đề xuất. Nếu nhà cung cấp lỗi, quá thời gian chờ hoặc JSON không hợp lệ, kết quả được đánh dấu “failed” và hệ thống dùng phương án dự phòng kèm cảnh báo “AI chưa phản hồi kịp…”.")
B("**Xếp lịch xác định.** Các hàm trong planner-schedule.ts quyết định phần còn lại: pickLodging() chọn một chỗ ở cho cả chuyến (ưu tiên đối tác, cảnh báo khi giá vượt khoảng 40% ngân sách); assignDays() chia điểm theo cụm gần nhau và theo ngày mưa; scheduleDay() xếp giờ theo giờ mở cửa, thời gian di chuyển theo phương tiện, chèn bữa trưa và tối, bỏ bớt điểm nếu quá muộn trong ngày.")
B("**Chi phí và cảnh báo.** Chi phí lấy từ giá catalog (nhân số khách, chỗ ở nhân số đêm và số phòng); mục chưa có giá ghi “Chưa có giá”. Cảnh báo được sinh cho ngày mưa, nhiệt độ từ 35°C, điểm có thể đóng cửa, vượt ngân sách và dữ liệu cũ. Mỗi lần chạy được lưu vết vào bảng ai_runs (yêu cầu đã ẩn bớt thông tin, kết quả đã kiểm tra, độ trễ).")
P("Trợ lý trò chuyện (ChatService) dùng cùng nguyên tắc: tách từ khóa trong câu hỏi, tìm địa điểm liên quan trong catalog, đưa các khối kiến thức đó vào ngữ cảnh và trả về câu trả lời kèm danh sách nguồn. Mọi lời gọi mô hình ngôn ngữ đi qua AiControlService, nơi kiểm tra tính năng có đang bật, chọn nhà cung cấp và mô hình, áp dụng giới hạn token và thời gian chờ (mặc định 30 giây). Các công cụ dữ liệu có thời gian chờ riêng: catalog.search 1,5 giây, weather.get 2,5 giây, ranking.score 0,9 giây.")
H(3, "3.2.3. Mô hình xếp hạng: phát biểu bài toán và thu thập dữ liệu")
P("Cho người dùng u, địa điểm ứng viên i có thật trong catalog và ngữ cảnh c, mô hình ước lượng p(u, i) là xác suất u có trải nghiệm tích cực với i. Điểm dùng để sắp xếp là FinalScore = p(u, i) × ContextMultiplier(i, c). Hệ số ngữ cảnh là luật minh bạch, không học từ dữ liệu: đóng cửa vào giờ dự kiến nhân 0,5; trời mưa và địa điểm ngoài trời (biển, thiên nhiên, vui chơi) nhân 0,8; xa hơn 25 km so với tâm chuyến đi nhân 0,85; thiếu dữ liệu thì giữ nguyên. Phần ngữ cảnh được tách khỏi mô hình học vì dữ liệu huấn luyện không chứa thông tin thời tiết hay giờ ghé thăm.")
figure("18-pipeline-hoc-may", "Quy trình xây dựng, tích hợp và huấn luyện lại mô hình xếp hạng")
P("Dữ liệu của ứng dụng lúc bắt đầu rất ít (khoảng 30 mục catalog và 22 tài khoản) nên không đủ để huấn luyện. Nếu chỉ lấy đánh giá theo từng địa điểm thì hầu hết người đánh giá chỉ xuất hiện một lần, không có lịch sử để cá nhân hóa. Nhóm thiết kế quy trình thu thập ba pha qua SerpApi (tổng 203 lượt gọi, trong hạn mức 246 lượt của gói miễn phí):")
B("Pha A – địa điểm (30 lượt): tìm theo thành phố × nhóm loại (bãi biển, quán ăn địa phương, cà phê, di tích, thiên nhiên, chợ, giải trí) với ngôn ngữ tiếng Việt.")
B("Pha B – người đánh giá (50 lượt): lấy đánh giá mới nhất của các địa điểm phổ biến để thu mã người đóng góp, ưu tiên Local Guide và văn bản tiếng Việt.")
B("Pha C – lịch sử từng người (123 lượt): dùng engine google_maps_contributor_reviews để lấy lịch sử đánh giá của mỗi người, chỉ giữ các đánh giá nằm trong vùng Đà Nẵng, Hội An, Huế.")
caption("Bảng", "Thống kê dữ liệu thu thập (tập R1)")
table(["Chỉ tiêu", "Giá trị"], [
    ["Tổng số địa điểm", "840 (Đà Nẵng 360, Huế 264, Hội An 216)"],
    ["Địa điểm nhập vào catalog ứng dụng", "437 (230 địa điểm, 207 nhà hàng)"],
    ["Số người đánh giá (đã ẩn danh)", "458"],
    ["Người có từ 3 đánh giá trong vùng", "82"],
    ["Tổng số đánh giá", "991"],
    ["Tỉ lệ đánh giá tiếng Việt", "37,4% (50,4% ở nhóm có từ 3 đánh giá)"],
    ["Phân bố số sao (1 → 5)", "27 / 12 / 40 / 141 / 771"],
    ["Thiếu mức giá / giờ mở cửa", "100% / 57,4%"],
], [7, 9])
figure("20-chart-du-lieu", "Phân bố dữ liệu theo thành phố, nhóm địa điểm và số sao")
P("Dữ liệu được ẩn danh ngay khi xử lý: mã người đóng góp được thay bằng sha256(SALT + contributor_id), không lưu tên, ảnh, đường dẫn hồ sơ hay toàn văn đánh giá. Dữ liệu thô chỉ lưu trên máy của nhóm, không đưa lên kho mã nguồn.")
H(3, "3.2.4. Gán nhãn, đặc trưng và chống rò rỉ dữ liệu")
P("Đánh giá từ 4 sao trở lên được gán nhãn dương (trải nghiệm tích cực), từ 2 sao trở xuống là âm tường minh, 3 sao bị loại. Với mỗi cặp dương, hệ thống lấy thêm 4 địa điểm âm ngẫu nhiên trong cùng thành phố mà người dùng chưa đánh giá. Nhãn từ đánh giá Google đo “trải nghiệm tích cực”, là đại diện gần đúng cho “mức độ quan tâm” mà ứng dụng cần dự đoán.")
caption("Bảng", "Các nhóm đặc trưng của mô hình (29 đặc trưng)")
table(["Nhóm", "Đặc trưng", "Ý nghĩa"], [
    ["Hồ sơ người dùng", "u_style (10 chiều), u_hist_n", "Tỉ lệ các nhóm địa điểm trong lịch sử dương, trộn với sở thích khai báo theo công thức (n·lịch sử + 3·khai báo)/(n + 3); số tương tác trước đó"],
    ["Địa điểm", "i_group (10 nhóm), i_type (3 loại), i_rating_bayes, i_log_reviews", "Nhóm và loại địa điểm; điểm đánh giá hiệu chỉnh Bayes (v·R + m·C)/(v + m) với m = 20, C = 4,69; log số lượt đánh giá"],
    ["Tương tác", "x_style_match, x_cooc, x_same_city_as_hist", "Cosine giữa hồ sơ và nhóm địa điểm; tín hiệu cộng tác (độ tương đồng địa điểm – địa điểm, 20 láng giềng); tỉ lệ lịch sử ở cùng thành phố"],
], [3, 5, 8])
P("Các đặc trưng về giá đã được thiết kế nhưng bị loại do 100% địa điểm thiếu mức giá; ngân sách được xử lý ở bước luật khi phục vụ. Đặc trưng thời tiết và giờ mở cửa cũng không đưa vào mô hình học vì lý do đã nêu.")
P("Nhóm đánh giá theo ba giao thức. **Tầng A** dùng GroupKFold 5 phần theo người dùng, kiểm tra trên mọi người dùng (424 người, 519 truy vấn xếp hạng; 2.615 cặp phân loại). **Tầng B** dành cho người có ít nhất 3 tương tác dương: giấu tương tác cuối cùng theo thời gian để kiểm tra khả năng cá nhân hóa (25 người). **Leave-items-out** giấu 20% địa điểm khỏi tập huấn luyện để đo khả năng gợi ý địa điểm mới (84 người, 87 truy vấn).")
P("Trong lần chạy đầu tiên, nhóm phát hiện và sửa hai lỗi rò rỉ dữ liệu. Thứ nhất, đặc trưng cộng tác x_cooc được tính trên ma trận có chứa chính người dùng đang xét, khiến 49,6% cặp dương có x_cooc > 0 và hệ số của đặc trưng này lên tới 3,73. Sau khi tính theo kiểu loại bỏ chính người dùng (leave-user-out), tỉ lệ giảm còn 2,53% và hệ số còn 0,065. Thứ hai, 402 địa điểm chỉ xuất hiện vì có người đánh giá (không có thống kê Google) nên gần như luôn là nhãn dương; Random Forest đã dựa vào dấu hiệu này. Giao thức chính vì vậy chỉ dùng 428 địa điểm có đầy đủ thống kê làm ứng viên.")
H(3, "3.2.5. Huấn luyện mô hình")
sel = M["selection"]["Tier_A"][0]["validation_ndcg10_grid"]["LR"]
P("LogisticRegression được huấn luyện với class_weight = \"balanced\", max_iter = 2000, đặc trưng chuẩn hóa bằng StandardScaler. Siêu tham số C được chọn trong lưới {0,01; 0,1; 1; 10} theo NDCG@10 trên tập validation (ví dụ ở fold 1: " + "; ".join(f"C = {k.replace('.', ',')}: {fmt(v)}" for k, v in sel.items()) + "), giá trị được chọn là **C = " + str(MODEL["selected_C"]) + "**. Ngưỡng phân loại tối ưu F1 trên validation là " + fmt(MODEL["threshold"]) + ". Mô hình phát hành **" + MODEL["model_version"] + "** được huấn luyện lại trên toàn bộ dữ liệu R1 sau khi chọn tham số, gồm " + f"{MODEL['training_pairs']:,}".replace(",", ".") + " cặp. Các mô hình đối chiếu gồm Random (ngẫu nhiên), Popularity (rating hiệu chỉnh × log số đánh giá), ItemKNN (thuần cộng tác), Random Forest 300 cây (min_samples_leaf = 2) và Histogram Gradient Boosting (100 vòng, 15 lá).")
figure("21-chart-he-so-lr", "Hệ số của mô hình Logistic Regression phát hành (16 hệ số lớn nhất)", width_cm=15.5)
P("Hình 3.3 cho thấy số lượt đánh giá (i_log_reviews) và nhóm địa điểm là các yếu tố ảnh hưởng mạnh nhất; nhóm “vui chơi”, “mua sắm”, “ăn uống” có hệ số âm do trong dữ liệu, các địa điểm này ít được đánh giá tích cực hơn so với tỉ lệ xuất hiện. Các hệ số hồ sơ (u_style) và độ hợp sở thích có giá trị dương nhưng nhỏ, phù hợp với việc dữ liệu cá nhân còn thưa.")
H(3, "3.2.6. Đánh giá độ chính xác của mô hình")
cls_rows = []
for k in ["Random", "Popularity", "LR", "RF", "HGB"]:
    c = tm("Tier_A", k)["classification"]
    cls_rows.append([{"Random": "Ngẫu nhiên", "Popularity": "Phổ biến", "LR": "**Logistic Regression**", "RF": "Random Forest", "HGB": "Gradient Boosting"}[k]] +
                    [fmt(c[a]["value"]) for a in ["Accuracy", "Precision", "Recall", "F1", "ROC_AUC"]])
caption("Bảng", "Kết quả phân loại tầng A (2.615 cặp, mỗi dương kèm 4 âm)")
table(["Mô hình", "Accuracy", "Precision", "Recall", "F1", "ROC-AUC"], cls_rows, [4.5, 2.3, 2.3, 2.3, 2.3, 2.3], center_cols=(1, 2, 3, 4, 5))
lr = tm("Tier_A", "LR")["classification"]
P("Ở bài toán phân loại, Logistic Regression đạt **Accuracy " + fmt(lr["Accuracy"]["value"] * 100, 1) + "%** (CI 95%: " + fmt(lr["Accuracy"]["ci95"][0] * 100, 1) + "–" + fmt(lr["Accuracy"]["ci95"][1] * 100, 1) + "%), **Recall " + fmt(lr["Recall"]["value"] * 100, 1) + "%** và **ROC-AUC " + fmt(lr["ROC_AUC"]["value"]) + "**, cao hơn rõ rệt so với xếp theo độ phổ biến (Accuracy 78,2%, ROC-AUC 0,813). Precision 54,2% thấp hơn Recall vì mô hình được huấn luyện cân bằng lớp trên tập có tỉ lệ 1 dương : 4 âm, nghĩa là mô hình ưu tiên không bỏ sót địa điểm phù hợp; với bài toán gợi ý, thứ tự xếp hạng quan trọng hơn ngưỡng cắt nên nhóm dùng chỉ số xếp hạng làm tiêu chí chính.")
rk_rows = []
for k in ["Random", "Popularity", "ItemKNN", "LR", "RF", "HGB"]:
    a, b = tm("Tier_A", k)["uniform"], tm("Tier_B", k)["uniform"]
    rk_rows.append([{"Random": "Ngẫu nhiên", "Popularity": "Phổ biến", "ItemKNN": "ItemKNN", "LR": "**Logistic Regression**", "RF": "Random Forest", "HGB": "Gradient Boosting"}[k],
                    fmt(a["HitRate@10"]["value"]), ci(a["NDCG@10"]), fmt(a["MRR"]["value"]), fmt(b["HitRate@10"]["value"]), ci(b["NDCG@10"])])
caption("Bảng", "Kết quả xếp hạng (1 dương + 99 âm, khoảng tin cậy 95%)")
table(["Mô hình", "A – Hit@10", "A – NDCG@10", "A – MRR", "B – Hit@10", "B – NDCG@10"], rk_rows, [3.3, 1.7, 3.9, 1.5, 1.7, 3.9], size=20, center_cols=(1, 2, 3, 4, 5))
da = M["tiers"]["Tier_A"]["all"]["paired_LR_minus_Popularity_NDCG10"]
db = M["tiers"]["Tier_B"]["all"]["paired_LR_minus_Popularity_NDCG10"]
P("Logistic Regression vượt baseline phổ biến ở cả hai tầng: hiệu số NDCG@10 ở tầng A là " + ci(da) + ", ở tầng B là " + ci(db) + "; cả hai khoảng tin cậy đều không chứa 0 nên khác biệt có ý nghĩa thống kê. Ở tầng A, địa điểm phù hợp nằm trong top 10 ở 62,9% lượt kiểm tra (so với 47,6% của baseline và 10,6% của chọn ngẫu nhiên). ItemKNN gần như ngang ngẫu nhiên vì dữ liệu cộng tác rất thưa: ở tầng A không có cặp ứng viên nào có x_cooc > 0.")
figure("22-chart-ndcg-so-sanh", "So sánh NDCG@10 của các mô hình theo ba giao thức đánh giá")
figure("23-chart-ndcg-k", "NDCG@K theo K của các mô hình ở tầng A")
figure("24-chart-roc", "Đường ROC ở tầng A", width_cm=12.5)
lio = M["tiers"]["Leave_items_out"]["all"]["models"]
P("Random Forest và Gradient Boosting có điểm cao hơn ở tầng A, nhưng phân tích cho thấy đây chủ yếu là do ghi nhớ địa điểm: ở fold 1, 89,7% cặp dương trong tập kiểm tra rơi vào địa điểm đã là dương trong tập huấn luyện, so với 17,3% ở mẫu âm. Khi kiểm tra trên địa điểm chưa từng thấy (leave-items-out), NDCG@10 của Random Forest giảm còn " + fmt(lio["RF"]["uniform"]["NDCG@10"]["value"]) + ", Logistic Regression đạt " + fmt(lio["LR"]["uniform"]["NDCG@10"]["value"]) + " và baseline phổ biến đạt " + fmt(lio["Popularity"]["uniform"]["NDCG@10"]["value"]) + " – ba mô hình tương đương nhau trong phạm vi khoảng tin cậy; riêng Recall phân loại của Random Forest tụt còn " + fmt(lio["RF"]["classification"]["Recall"]["value"]) + " trong khi Logistic Regression giữ " + fmt(lio["LR"]["classification"]["Recall"]["value"]) + " và ROC-AUC " + fmt(lio["LR"]["classification"]["ROC_AUC"]["value"]) + " (cao nhất). Nhóm chọn Logistic Regression để phát hành vì kết quả ổn định hơn trên địa điểm mới, giải thích được và có thể cài đặt chính xác trong backend.")
caption("Bảng", "Ablation ở tầng B (NDCG@10)")
table(["Biến thể", "NDCG@10 [CI 95%]"], [
    ["Logistic Regression đầy đủ", ci(tm("Tier_B", "LR")["uniform"]["NDCG@10"])],
    ["Bỏ tín hiệu cộng tác x_cooc", ci(tm("Tier_B", "LR_without_cooc")["uniform"]["NDCG@10"])],
    ["Bỏ hồ sơ người dùng", ci(tm("Tier_B", "LR_without_profile")["uniform"]["NDCG@10"])],
    ["Chỉ dùng đặc trưng phổ biến", ci(tm("Tier_B", "LR_popularity_only")["uniform"]["NDCG@10"])],
], [9, 7], center_cols=(1,))
figure("25-chart-ablation", "So sánh các biến thể ablation ở tầng B")
P("Mô hình đầy đủ cho điểm cao nhất, nhưng với 25 người ở tầng B, khoảng tin cậy của các biến thể còn chồng lấn nhau; nhóm không kết luận chắc chắn về đóng góp riêng của từng nhóm đặc trưng.")
H(3, "3.2.7. Tích hợp mô hình vào backend")
P("Script export.py xuất ba tệp: ranker-v1.json (thứ tự đặc trưng, tham số chuẩn hóa, hệ số, ngưỡng, luật ngữ cảnh, tóm tắt chỉ số), item-neighbors-v1.json (20 địa điểm lân cận cộng tác của mỗi địa điểm) và parity-fixtures.json (45 ca kiểm thử). Module personalization trong NestJS cài đặt lại toàn bộ phép tính đặc trưng bằng TypeScript (feature-builder.ts) và nạp mô hình khi khởi động (RankerService); kiểm thử Jest đảm bảo vector đặc trưng và xác suất khớp với Python tới sai số 1e-6 trên cả 45 ca.")
B("**Hồ sơ người dùng** (PersonalizationProfileService) được dựng từ các sự kiện favorite, add_to_trip, book, reserve, review_positive, survey_like trong user_interactions, danh sách yêu thích, các điểm trong chuyến đi, đánh giá từ 4 sao và sở thích khai báo; hồ sơ được đệm 60 giây.")
B("**Điểm phù hợp** = xác suất LR × hệ số ngữ cảnh; phần trăm hiển thị “Phù hợp NN%” = làm tròn(điểm × 100). Xác suất này là điểm xếp hạng, không phải xác suất đã hiệu chỉnh.")
B("**Lý do đề xuất** (reasons.ts) lấy từ các đặc trưng có đóng góp dương lớn nhất (giá trị chuẩn hóa × hệ số): “Hợp sở thích …”, “Đúng kiểu … bạn hay chọn”, “Người có gu giống bạn cũng thích”, “Được nhiều người đánh giá cao”, cộng thêm “Trong nhà – hợp trời mưa” và “Đang mở cửa” khi có dữ liệu; tối đa 3 lý do.")
B("**Điểm cuối API:** GET /v1/recommendations (gợi ý kèm score, matchPercent, reasons, modelVersion; tham số thành phố, loại, thời tiết, ngày), GET /v1/catalog/items?sort=for_you (xếp hạng lại toàn bộ kết quả lọc rồi mới phân trang), AI Planner và gợi ý thay thế dùng chung điểm số.")
B("**Quản trị:** trang “Mô hình gợi ý” hiển thị phiên bản, chỉ số, hệ số, thống kê tương tác và công tắc bật/tắt; khi tắt, hệ thống quay về thứ tự catalog.")
H(3, "3.2.8. Kiểm thử thực tế phần AI")
P("Ngoài đánh giá ngoại tuyến, nhóm kiểm thử phần AI trên hệ thống đang chạy thật (backend production tại VPS, CSDL Supabase, mô hình " + RT["model"] + ") ngày 11/11/2026. Mã kiểm thử và kết quả thô được lưu tại docs/BaoCao_word/diagrams_v2/realtest.")
P("**(a) Kiểm thử tự động.** Bộ pytest của pipeline học máy đạt 22/22 ca (đặc trưng, chống rò rỉ, nhãn R2). Các bộ Jest liên quan đến AI (planner-schedule, planner.service, feature-builder, context, serving – gồm 45 ca đối chiếu Python ↔ TypeScript) đạt 91/91 ca.")
clear, rain = RT["prod_clear"]["items"], RT["prod_rain"]["items"]
rows = []
for i in range(10):
    a, b = clear[i], rain[i]
    rows.append([str(i + 1), f"{a['name']} ({a['pct']}%)", f"{b['name']} ({b['pct']}%)"])
P("**(b) Gợi ý cho khách vãng lai và ảnh hưởng của thời tiết.** Gọi GET /v1/recommendations?city=Da Nang&type=PLACE&limit=10 với weather=clear và weather=rain. Bảng 3.7 cho thấy khi trời mưa, các điểm ngoài trời (Ngũ Hành Sơn, bãi biển An Bàng, Mỹ Khê, công viên nước Mikazuki, Bà Nà Hills) bị nhân hệ số 0,8 và rời khỏi top 10, nhường chỗ cho bảo tàng, chùa, chợ. Thời gian phản hồi lần đầu là " + fmt(RT["prod_clear"]["ms"] / 1000, 1) + " giây (nạp catalog), các lần sau khoảng " + str(RT["prod_rain"]["ms"]) + " ms nhờ bộ đệm.")
caption("Bảng", "Top 10 gợi ý tại Đà Nẵng trên server thật: trời quang và trời mưa")
table(["#", "weather = clear", "weather = rain"], rows, [1, 7.5, 7.5], size=22, center_cols=(0,))
cul = ST["culture"]; bea = ST["beach"]; foo = ST["food"]
P("**(c) Ảnh hưởng của hồ sơ người dùng.** Lấy 60 ứng viên thật ở Đà Nẵng (30 địa điểm, 30 nhà hàng) từ API, chấm điểm bằng chính mã phục vụ của backend (RankerService) với ba hồ sơ: chưa có hồ sơ, chỉ có sở thích khai báo, và khai báo kèm 2 lượt yêu thích. Chỉ số đo là thứ hạng trung bình của các địa điểm thuộc nhóm người dùng thích (càng nhỏ càng tốt). Với người thích văn hóa, thứ hạng trung bình của 7 điểm văn hóa giảm từ " + fmt(cul["guest"]["meanRank"], 1) + " xuống " + fmt(cul["declared"]["meanRank"], 1) + " và số điểm văn hóa trong top 10 tăng từ " + str(cul["guest"]["top10"]) + " lên " + str(cul["declared"]["top10"]) + "; các thẻ nhận lý do “Hợp sở thích văn hóa”, “Đúng kiểu văn hóa bạn hay chọn”. Với người thích biển, điểm biển còn lại tăng từ hạng " + fmt(bea["guest"]["meanRank"], 0) + " lên hạng " + fmt(bea["declared"]["meanRank"], 0) + "; với người thích ăn uống, thứ hạng trung bình của quán ăn, cà phê cải thiện từ " + fmt(foo["guest"]["meanRank"], 1) + " xuống " + fmt(foo["declared"]["meanRank"], 1) + ".")
figure("26-chart-test-thuc-te", "Kiểm thử thực tế: thứ hạng trung bình của nhóm địa điểm ưa thích theo hồ sơ")
P("Kết quả cũng chỉ ra hai hạn chế cần ghi nhận trung thực. Thứ nhất, các địa điểm rất nổi tiếng (hàng chục nghìn lượt đánh giá) có điểm gần 100% với mọi hồ sơ, vì hệ số của log số lượt đánh giá lớn; cá nhân hóa thể hiện chủ yếu ở các vị trí sau nhóm này. Thứ hai, nhà hàng có hệ số loại âm nên vẫn xếp sau địa điểm tham quan ngay cả với người thích ăn uống; thêm lượt yêu thích không cải thiện thêm so với chỉ khai báo, phù hợp với kết quả ablation là tín hiệu hồ sơ còn yếu khi dữ liệu cá nhân thưa.")
pl = PL["data"]
P("**(d) AI Planner trên server thật.** Gửi yêu cầu lập lịch 2 ngày tại Đà Nẵng (20–21/11/2026), 2 khách, ngân sách 4.000.000 đ, sở thích văn hóa và ẩm thực, đi xe máy. Hệ thống trả kết quả sau " + fmt(PL["ms"] / 1000, 1) + " giây (gồm gọi mô hình ngôn ngữ). Toàn bộ " + str(sum(len(d["items"]) for d in pl["days"])) + " điểm trong lịch trình và chỗ ở đều là bản ghi có thật trong catalog (nguồn VivuGo hoặc Google Places), mô hình ngôn ngữ đặt chủ đề cho từng ngày, còn giờ giấc, quãng đường do backend tính.")
prow = []
for di, d in enumerate(pl["days"]):
    for it in d["items"]:
        km = it.get("distanceMetersFromPrevious")
        prow.append([f"Ngày {di + 1}", f"{it['startTime']}–{it['endTime']}", it["title"].split(" :")[0][:42],
                     "Nhà hàng" if it["type"] == "RESTAURANT" else "Tham quan", "–" if km is None else fmt(km / 1000, 1) + " km"])
caption("Bảng", "Lịch trình do AI Planner tạo trên server thật (chỗ ở: " + pl["lodging"]["title"] + ")")
table(["Ngày", "Giờ", "Địa điểm", "Loại", "Từ điểm trước"], prow, [1.9, 2.6, 6.6, 2.4, 2.5], size=22, center_cols=(0, 1, 4))
w1, w2 = pl["days"][0]["weather"], pl["days"][1]["weather"]
P("Chủ đề do mô hình ngôn ngữ đề xuất là “" + pl["days"][0]["theme"] + "” và “" + pl["days"][1]["theme"] + "”. Dự báo thời tiết thật (Open-Meteo) cho hai ngày có xác suất mưa " + str(w1["precipitationProbability"]) + "% và " + str(w2["precipitationProbability"]) + "%, nên hệ thống sinh cảnh báo và ưu tiên điểm trong nhà (Bảo tàng 3D Art in Paradise ở ngày 1). Chi phí chỗ ở " + f"{pl['costBreakdown']['accommodationMinor']:,}".replace(",", ".") + " đ được tính từ giá catalog; các mục chưa có giá được ghi rõ và có cảnh báo “chi phí chỉ là ước tính một phần”. Hạn chế quan sát được: ngày 2 là chuyến đi Hội An cách chỗ ở khoảng 23 km, hợp lý về du lịch nhưng nên có thêm ràng buộc khoảng cách theo yêu cầu của người dùng.")
H(3, "3.2.9. Vòng phản hồi và huấn luyện lại")
P("Bảng user_interactions ghi nhận các sự kiện: lượt hiển thị và xem chi tiết (do client gửi), thả tim, thêm vào chuyến, đặt phòng, đặt bàn, đánh giá (do backend tự ghi, không tin client), cùng sự kiện “Không quan tâm” và câu trả lời trong trang Khảo sát sở thích. Mỗi người tham gia khảo sát chọn “Quan tâm / Không quan tâm / Bỏ qua” cho 24 địa điểm thật, tạo ra nhãn “quan tâm” đúng với mục tiêu của ứng dụng. Quy trình huấn luyện lại gồm ba bước: xuất dữ liệu ẩn danh bằng export-ml-interactions.mjs, chạy python -m vivugo_ml.pipeline all, khởi động lại backend. Khi có ít nhất 10 người dùng đủ điều kiện, báo cáo tự bổ sung tầng đánh giá trên người dùng VivuGo (R2); tại thời điểm viết báo cáo tầng này chưa đủ dữ liệu.")

# ------------------------------------------------------------------ 3.3 web + mobile
H(2, "3.3. Xây dựng website và ứng dụng di động")
H(3, "3.3.1. Các chức năng đã xây dựng")
caption("Bảng", "Tổng hợp chức năng theo phân hệ")
table(["Phân hệ", "Chức năng"], [
    ["Khách du lịch (web, di động)", "Đăng ký/đăng nhập email và Google; khám phá, tìm kiếm, lọc, bản đồ; chi tiết địa điểm, ảnh, đánh giá; gợi ý “Dành cho bạn”; khảo sát sở thích; yêu thích; đặt phòng và thanh toán PayOS; đặt bàn; AI Planner và chỉnh sửa lịch trình; trợ lý AI; tin tức, cộng đồng, lịch trình mẫu; thông báo đẩy; chế độ sáng/tối"],
    ["Đối tác", "Đăng ký đối tác; quản lý cơ sở lưu trú, loại phòng, giá, lịch trống 90 ngày, chính sách hủy; quản lý nhà hàng và khung giờ; xem đơn đặt phòng và xác nhận/từ chối đặt bàn; bài viết quảng bá"],
    ["Quản trị", "Tổng quan; duyệt địa điểm, ảnh, nhà hàng, đối tác, khiếu nại sở hữu; đơn và thanh toán (đối soát); người dùng và vai trò; tin tức, cộng đồng, nội dung nổi bật; trung tâm AI (nhà cung cấp, prompt, tính năng, nhật ký); mô hình gợi ý; cấu hình thời tiết và website"],
], [4, 12])
H(3, "3.3.2. Website khách hàng")
P("Website được xây dựng bằng React 19 và Vite, giao tiếp với backend qua lớp service dùng chung; trạng thái đăng nhập lấy từ Firebase Authentication. Các trang chính gồm trang chủ, Khám phá (có mục “Dành cho bạn” hiển thị phần trăm phù hợp và lý do), Lưu trú (sắp xếp “Phù hợp với bạn”), chi tiết địa điểm, AI Planner, Khảo sát sở thích và quản lý đơn.")


def shot(n, title, width_cm=None):
    s = shots[n]
    cx, cy = s["cx"], s["cy"]
    if width_cm:
        f = Cm(width_cm) / cx
        cx, cy = int(cx * f), int(cy * f)
    picture(s["blob"], cx=cx, cy=cy)
    caption("Hình", title)


shot(20, "Trang chủ website VivuGo")
shot(21, "Trang Khám phá với mục “Dành cho bạn” (điểm phù hợp và lý do đề xuất)")
shot(22, "Trang Lưu trú với sắp xếp “Phù hợp với bạn”")
shot(23, "Trang chi tiết địa điểm")
shot(24, "Màn hình AI Planner")
shot(25, "Trang Khảo sát sở thích")
shot(26, "Trang quản lý đơn đặt phòng của du khách")
H(3, "3.3.3. Ứng dụng di động")
P("Ứng dụng di động giữ cùng nhận diện với website nhưng được thiết kế lại cho thao tác một tay: thanh điều hướng nổi với nút AI ở giữa, bộ lọc dạng bottom sheet, danh sách tự tải thêm khi cuộn, bộ nhớ đệm khi mất mạng và thông báo đẩy. Ứng dụng gọi cùng các API /v1 với website nên điểm phù hợp và lý do đề xuất trên hai nền tảng là như nhau.")
shot(27, "Trang chủ ứng dụng di động với mục “Dành cho bạn”")
shot(28, "Màn hình Khám phá trên di động")
shot(29, "Màn hình chi tiết địa điểm trên di động")
shot(30, "Khảo sát sở thích trên di động")
H(3, "3.3.4. Cổng quản trị và cổng đối tác")
shot(31, "Trang “Mô hình gợi ý” trong cổng quản trị")
shot(32, "Trung tâm AI trong cổng quản trị")
shot(33, "Trang tổng quan cổng quản trị")
shot(34, "Quản lý cơ sở lưu trú trong cổng đối tác")

# ------------------------------------------------------------------ 3.4 kiểm thử
H(2, "3.4. Kiểm thử")
TEST = json.loads((HERE / "diagrams_v2" / "realtest" / "test_summary.json").read_text(encoding="utf-8"))
caption("Bảng", "Kết quả kiểm thử tự động")
table(["Phần", "Công cụ", "Kết quả"], [
    ["Backend", "Jest", TEST["backend"]],
    ["Ứng dụng di động", "flutter test", TEST["mobile"]],
    ["Website, cổng quản trị, cổng đối tác", "TypeScript, Vite/Next build", "Biên dịch và build thành công, đã triển khai trên Vercel"],
    ["Pipeline học máy", "pytest", "22/22 kiểm thử đạt (đặc trưng, chống rò rỉ, nhãn R2)"],
], [4, 3.6, 8.4])
P("Ngoài kiểm thử tự động, nhóm kiểm thử thủ công trên trình duyệt (cỡ màn hình máy tính và 390 px) và trên điện thoại Samsung Galaxy S21 Ultra: các luồng đăng nhập quay lại đúng trang, đặt phòng đến bước chuyển sang PayOS, đặt bàn, gợi ý cá nhân hóa, thay đổi theo thời tiết, khảo sát sở thích và chế độ tối. Các lỗi phát hiện trong quá trình kiểm thử (như nút tìm kiếm bị lệch khi đóng danh sách gợi ý, thẻ gợi ý tràn 1 px, địa điểm trùng tên) đã được sửa và kiểm tra lại. Kết quả kiểm thử thực tế phần AI được trình bày ở mục 3.2.8.")

# ------------------------------------------------------------------ 3.5 triển khai
H(2, "3.5. Triển khai")
P("Hệ thống đã được triển khai thật để kiểm thử và demo. Phương án được chọn dựa trên chi phí, độ ổn định và việc VPS của nhóm đang chạy sẵn một ứng dụng khác:")
B("Ba giao diện web triển khai trên Vercel: website khách hàng (vivugo.vercel.app), cổng quản trị (vivugo-admin.vercel.app) và cổng đối tác (vivugo-partner.vercel.app); có sẵn HTTPS và CDN, chỉ các biến môi trường công khai được đưa lên.")
B("Backend NestJS chạy trên VPS Ubuntu 24.04, quản lý tiến trình bằng PM2 (cổng nội bộ 3100), đứng sau reverse proxy Caddy cấp HTTPS tự động. Caddy đã phục vụ ứng dụng sẵn có trên VPS nên backend được thêm vào như một site riêng, không ảnh hưởng ứng dụng kia. Kho mã vẫn giữ cấu hình Docker và Nginx làm phương án thay thế.")
B("CSDL giữ trên Supabase (PostgreSQL 17, Singapore) vì đã có sẵn PostGIS, đã có migration và không phải tự quản trị PostgreSQL trên VPS. Gói miễn phí không tự sao lưu, nên nhóm xuất dữ liệu bằng script export-db.js của backend trước mỗi đợt triển khai và trước buổi bảo vệ.")
B("Ứng dụng di động phát hành dạng tệp APK ký bằng khóa release, trỏ tới địa chỉ HTTPS của backend.")
B("Thanh toán có hai chế độ do quản trị viên chuyển đổi trên cổng quản trị: Demo (mặc định; khách quét mã QR mở trang thanh toán thử của VivuGo, không chuyển tiền, đơn được đánh dấu riêng và không tính vào doanh thu) và Thật (PayOS, quét mã VietQR là chuyển tiền thật).")
figure("19-trien-khai", "Sơ đồ triển khai hệ thống VivuGo")

# ================================================================== KẾT LUẬN
H(1, "KẾT LUẬN", page_break=True)
H(2, "1. Kết quả đạt được")
B("Hoàn thiện hệ thống VivuGo gồm website, ứng dụng di động, cổng đối tác và cổng quản trị trên một backend NestJS với 63 bảng dữ liệu và khoảng 200 endpoint; đã triển khai thật (Vercel, VPS, Supabase).")
B("Hoàn thành luồng đặt phòng có giữ chỗ, hết hạn tự động và thanh toán PayOS; đặt bàn nhà hàng; thông báo đẩy.")
B("Xây dựng AI Travel Planner có grounding và cơ chế dự phòng, kết hợp với mô hình xếp hạng tự huấn luyện; kiểm thử trên server thật cho lịch trình chỉ gồm địa điểm có thật, có tính thời tiết và cảnh báo.")
B("Thu thập 991 đánh giá thật đã ẩn danh của 458 người về 840 địa điểm; mô hình Logistic Regression đạt Accuracy 82,6%, ROC-AUC 0,892 và vượt phương pháp phổ biến có ý nghĩa thống kê (NDCG@10: 0,310 so với 0,251 ở tầng A; 0,352 so với 0,173 ở tầng B).")
B("Phát hiện và xử lý hai nguồn rò rỉ dữ liệu, báo cáo trung thực cả các kết quả chưa thuận lợi (đánh giá trên địa điểm mới, điểm bão hòa ở địa điểm nổi tiếng).")
B("Tích hợp mô hình vào backend với kiểm thử đối chiếu, hiển thị điểm phù hợp và lý do trên web, di động; có trang quản trị mô hình và quy trình huấn luyện lại.")
H(2, "2. Những hạn chế còn tồn tại")
B("Dữ liệu huấn luyện còn nhỏ và lệch về đánh giá tích cực; số người dùng ở tầng đánh giá cá nhân hóa (25 người) chưa đủ để kết luận chắc chắn về từng nhóm đặc trưng.")
B("Mô hình phụ thuộc mạnh vào độ phổ biến; nhà hàng xếp sau địa điểm tham quan; chưa có dữ liệu mức giá nên chưa đưa ngân sách vào mô hình học.")
B("Ứng dụng iOS chưa được build và kiểm thử; PayOS không có môi trường thử nên khi trình diễn dùng cổng thanh toán demo của nhóm; chưa hoàn tiền tự động.")
B("Dữ liệu tương tác thật trong ứng dụng (R2) mới bắt đầu được thu thập.")
H(2, "3. Hướng phát triển")
B("Thu thập thêm dữ liệu khảo sát và tương tác thật, huấn luyện lại định kỳ và so sánh trực tuyến (A/B) giữa mô hình và phương pháp cơ sở; hiệu chỉnh xác suất để phần trăm phù hợp phân biệt rõ hơn.")
B("Huấn luyện mô hình riêng cho nhà hàng, bổ sung dữ liệu giá và thực đơn; thêm ràng buộc khoảng cách tối đa trong AI Planner.")
B("Bổ sung mô hình phân tích cảm xúc theo khía cạnh cho đánh giá tiếng Việt (bộ dữ liệu VLSP 2018) để tạo đặc trưng “khách hay khen vị trí, sạch sẽ”.")
B("Mở rộng sang các tỉnh thành khác; hoàn thiện phiên bản iOS và nhắc lịch trình theo ngày.")

# ================================================================== TÀI LIỆU THAM KHẢO
H(1, "TÀI LIỆU THAM KHẢO", page_break=True)
P("Tiếng Việt:", first=0)
refs_vi = ["[1] Trường Đại học Công nghệ Thông tin và Truyền thông Việt - Hàn (2026), Đề cương Đồ án chuyên ngành 2: Xây dựng ứng dụng hướng dẫn du lịch VivuGo tích hợp AI lập kế hoạch và cá nhân hóa xếp hạng địa điểm.",
           "[2] VLSP (2018), Bộ dữ liệu phân tích cảm xúc theo khía cạnh cho đánh giá khách sạn và nhà hàng tiếng Việt, https://github.com/ds4v/absa-vlsp-2018."]
refs_en = ["[3] F. Ricci, L. Rokach, B. Shapira (2015), Recommender Systems Handbook, 2nd ed., Springer.",
           "[4] T.-Y. Liu (2009), Learning to Rank for Information Retrieval, Foundations and Trends in Information Retrieval, 3(3), 225–331.",
           "[5] K. Järvelin, J. Kekäläinen (2002), Cumulated gain-based evaluation of IR techniques, ACM Transactions on Information Systems, 20(4), 422–446.",
           "[6] B. Efron, R. J. Tibshirani (1993), An Introduction to the Bootstrap, Chapman & Hall.",
           "[7] F. Pedregosa et al. (2011), Scikit-learn: Machine Learning in Python, Journal of Machine Learning Research, 12, 2825–2830.",
           "[8] NestJS Documentation, https://docs.nestjs.com.", "[9] Prisma Documentation, https://www.prisma.io/docs.",
           "[10] Flutter Documentation, https://docs.flutter.dev.", "[11] Firebase Documentation, https://firebase.google.com/docs.",
           "[12] PayOS Developer Documentation, https://payos.vn/docs.",
           "[13] SerpApi, Google Maps Contributor Reviews API, https://serpapi.com/google-maps-contributor-reviews-api.",
           "[14] Open-Meteo, Weather Forecast API, https://open-meteo.com/en/docs."]
for r in refs_vi:
    P(r, first=0)
P("Tiếng Anh:", first=0)
for r in refs_en:
    P(r, first=0)

doc.save(str(OUT))
print("saved", OUT, "figures/tables per chapter done")
