import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { ArrowRight, Buildings, CalendarCheck, ChartLineUp, CheckCircle, Clock, Handshake, Robot, SealCheck, XCircle } from "@phosphor-icons/react";
import styles from "./Partner.module.scss";
import { useViewer } from "../Review/hooks/useViewer";
import { useSiteSettings } from "../../context/SiteSettingsContext";
import { fetchMyApplication, submitApplication, type PartnerApplication } from "../../services/partnerService";
import { apiErrorMessage } from "../../utils/apiError";
import StatusState from "../../components/Ui/StatusState/StatusState";

const TYPES = [
  ["HOTEL", "Khách sạn"],
  ["HOMESTAY", "Homestay"],
  ["VILLA", "Villa"],
  ["RESORT", "Resort"],
  ["GUESTHOUSE", "Nhà nghỉ"],
  ["HOSTEL", "Hostel"],
  ["APARTMENT", "Căn hộ"],
  ["RESTAURANT", "Nhà hàng"],
] as const;

const PARTNER_PORTAL = (import.meta.env.VITE_PARTNER_URL || import.meta.env.VITE_PARTNER_PORTAL_URL) as string | undefined || "https://vivugo-partner.vercel.app";

const EMPTY = { businessName: "", businessType: "HOTEL", legalName: "", taxCode: "", contactEmail: "", contactPhone: "", city: "", address: "", website: "", note: "" };

/** "Trở thành đối tác": public pitch + application form + live application status. */
const Partner: React.FC = () => {
  const navigate = useNavigate();
  const site = useSiteSettings();
  const { viewer, ready } = useViewer();
  const [application, setApplication] = useState<PartnerApplication | null | undefined>(undefined);
  const [form, setForm] = useState({ ...EMPTY });
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const formRef = useRef<HTMLDivElement>(null);

  const loadApplication = useCallback(() => {
    if (!ready) return;
    if (!viewer) {
      setApplication(null);
      setLoadError("");
      return;
    }
    setLoadError("");
    setApplication(undefined);
    fetchMyApplication()
      .then((app) => {
        setApplication(app);
        if (app) {
          setForm({
            businessName: app.businessName,
            businessType: app.businessType ?? "HOTEL",
            legalName: app.legalName ?? "",
            taxCode: app.taxCode ?? "",
            contactEmail: app.contactEmail ?? "",
            contactPhone: app.contactPhone ?? "",
            city: app.city ?? "",
            address: app.address ?? "",
            website: app.website ?? "",
            note: app.applicationNote ?? "",
          });
        } else {
          setForm((f) => ({ ...f, contactEmail: viewer.email ?? "" }));
        }
      })
      .catch((caught) => {
        setApplication(null);
        setLoadError(apiErrorMessage(caught, "Không thể tải trạng thái đơn đăng ký đối tác."));
      });
  }, [ready, viewer]);

  useEffect(() => {
    loadApplication();
  }, [loadApplication]);

  const set = (key: keyof typeof EMPTY, value: string) => setForm((f) => ({ ...f, [key]: value }));

  const scrollToForm = () => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!viewer) return navigate("/auth", { state: { from: "/partner" } });
    setBusy(true);
    setError("");
    try {
      const saved = await submitApplication(form);
      setApplication(saved);
      setEditing(false);
      toast.success("Đã gửi đơn đăng ký. Chúng tôi sẽ liên hệ sau khi xem xét.");
    } catch (caught) {
      setError(apiErrorMessage(caught, "Không gửi được đơn đăng ký."));
    } finally {
      setBusy(false);
    }
  };

  const showForm = !application || editing;

  return (
    <main className={styles.page}>
      <section className={styles.hero}>
        <div className={`${styles.container} ${styles.heroGrid}`}>
          <div>
            <span className={styles.eyebrow}><Handshake size={16} weight="fill" /> Đối tác {site.siteName}</span>
            <h1 className={styles.title}>
              Đưa cơ sở của bạn đến <span>du khách đang lên kế hoạch</span>
            </h1>
            <p className={styles.lead}>
              Khách sạn, homestay, villa hay nhà nghỉ — khi được duyệt, cơ sở của bạn có nút “Đặt phòng” trực tiếp và được AI gợi ý vào lịch trình của du khách phù hợp ngân sách.
            </p>
            <div className={styles.heroActions}>
              <button type="button" className={styles.btn} onClick={scrollToForm}>
                Đăng ký làm đối tác <ArrowRight size={18} weight="bold" />
              </button>
              {application?.status === "ACTIVE" && (
                <a className={`${styles.btn} ${styles.ghost}`} href={PARTNER_PORTAL} target="_blank" rel="noreferrer">Mở cổng đối tác</a>
              )}
            </div>
          </div>
          <div className={styles.heroVisual} aria-hidden="true">
            <div className={styles.mockStat}>
              <div><strong>0%</strong><span>phí đăng ký</span></div>
              <div><strong>24/7</strong><span>nhận đặt phòng</span></div>
              <div><strong>AI</strong><span>gợi ý lịch trình</span></div>
            </div>
            <div className={styles.mockCard}>
              <small>Đặt phòng mới</small>
              <strong>Phòng Deluxe hướng biển · 2 đêm</strong>
              <div className={styles.row}><span>Nhận phòng 18/10 · 2 khách</span><span className={styles.pill}>Đã xác nhận</span></div>
            </div>
          </div>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <h2>Vì sao hợp tác với {site.siteName}?</h2>
            <p>Du khách lên lịch trình bằng AI và đặt chỗ ở ngay trong lịch trình đó.</p>
          </div>
          <div className={styles.benefits}>
            {[
              { icon: <CalendarCheck size={26} weight="duotone" />, title: "Đặt phòng trực tiếp", text: "Quản lý giá, số phòng trống và chính sách theo từng ngày; đơn đặt phòng về thẳng cổng đối tác." },
              { icon: <Robot size={26} weight="duotone" />, title: "Được AI gợi ý", text: "Cơ sở đối tác được ưu tiên khi AI chọn chỗ ở trong ngân sách cho lịch trình của du khách." },
              { icon: <ChartLineUp size={26} weight="duotone" />, title: "Minh bạch, đánh giá thật", text: "Chỉ khách đã lưu trú mới đánh giá được — điểm của bạn phản ánh trải nghiệm thật." },
            ].map((b) => (
              <article key={b.title} className={styles.benefit}>
                <div className={styles.icon}>{b.icon}</div>
                <h3>{b.title}</h3>
                <p>{b.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className={styles.section} style={{ paddingTop: 0 }}>
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <h2>4 bước để bắt đầu nhận khách</h2>
          </div>
          <div className={styles.steps}>
            {[
              ["Gửi đơn đăng ký", "Điền thông tin doanh nghiệp và người liên hệ ở bên dưới."],
              ["Quản trị viên xác minh", "Chúng tôi kiểm tra thông tin và cấp quyền đối tác cho tài khoản của bạn."],
              ["Tạo cơ sở & gửi duyệt", "Thêm ảnh, loại phòng, giá, phòng trống và chính sách trong cổng đối tác."],
              ["Mở bán", "Sau khi cơ sở được duyệt, nút “Đặt phòng” xuất hiện trên web."],
            ].map(([title, text], i) => (
              <div key={title} className={styles.step}>
                <div className={styles.n}>{i + 1}</div>
                <strong>{title}</strong>
                <p>{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className={styles.section} style={{ paddingTop: 0 }} ref={formRef}>
        <div className={`${styles.container} ${styles.formWrap}`}>
          <aside className={styles.aside}>
            <h3>Đơn đăng ký đối tác</h3>
            <p>Thông tin chỉ dùng để xác minh và liên hệ, không hiển thị công khai.</p>
            <ul>
              <li>Xét duyệt trong giờ làm việc</li>
              <li>Có thể sửa và gửi lại nếu bị từ chối</li>
              <li>Nhà hàng: chức năng đặt bàn sẽ mở sau</li>
            </ul>
          </aside>

          <div className={styles.card}>
            {application === undefined ? (
              <p className={styles.hint}>Đang tải…</p>
            ) : loadError ? (
              <StatusState
                type="error"
                title="Không tải được đơn đăng ký đối tác"
                description={loadError}
                onRetry={loadApplication}
              />
            ) : !viewer ? (
              <div className={styles.status}>
                <Buildings size={42} weight="duotone" color="#00a8a2" />
                <h3>Đăng nhập để đăng ký</h3>
                <p>Đơn đăng ký gắn với tài khoản {site.siteName} của bạn — tài khoản đó sẽ được cấp quyền vào cổng đối tác.</p>
                <button type="button" className={styles.btn} onClick={() => navigate("/auth", { state: { from: "/partner" } })}>Đăng nhập / Đăng ký</button>
              </div>
            ) : !showForm && application ? (
              <div className={styles.status}>
                {application.status === "PENDING" && (
                  <>
                    <span className={`${styles.badge} ${styles.wait}`}><Clock size={16} weight="fill" /> Đang chờ duyệt</span>
                    <h3>{application.businessName}</h3>
                    <p>Đơn của bạn đã được gửi{application.submittedAt ? ` lúc ${new Date(application.submittedAt).toLocaleString("vi-VN")}` : ""}. Quản trị viên sẽ xác minh và phản hồi sớm.</p>
                    <button type="button" className={`${styles.btn} ${styles.ghost}`} onClick={() => setEditing(true)}>Cập nhật thông tin</button>
                  </>
                )}
                {application.status === "ACTIVE" && (
                  <>
                    <span className={`${styles.badge} ${styles.ok}`}><SealCheck size={16} weight="fill" /> Đã là đối tác</span>
                    <h3>{application.businessName}</h3>
                    <p>Tài khoản của bạn đã được duyệt. Vào cổng đối tác để tạo cơ sở, thêm phòng, giá và gửi duyệt mở bán.</p>
                    <a className={styles.btn} href={PARTNER_PORTAL} target="_blank" rel="noreferrer">Mở cổng đối tác <ArrowRight size={18} weight="bold" /></a>
                  </>
                )}
                {application.status === "REJECTED" && (
                  <>
                    <span className={`${styles.badge} ${styles.bad}`}><XCircle size={16} weight="fill" /> Chưa được duyệt</span>
                    <h3>{application.businessName}</h3>
                    {application.decisionReason && <div className={styles.reason}><strong>Lý do:</strong> {application.decisionReason}</div>}
                    <button type="button" className={styles.btn} onClick={() => setEditing(true)}>Sửa và gửi lại</button>
                  </>
                )}
                {application.status === "SUSPENDED" && (
                  <>
                    <span className={`${styles.badge} ${styles.bad}`}><XCircle size={16} weight="fill" /> Đang tạm ngưng</span>
                    <h3>{application.businessName}</h3>
                    {application.decisionReason && <div className={styles.reason}><strong>Lý do:</strong> {application.decisionReason}</div>}
                    <p>Vui lòng liên hệ {site.contactEmail || "bộ phận hỗ trợ"} để được hỗ trợ.</p>
                  </>
                )}
              </div>
            ) : (
              <form onSubmit={submit}>
                <div className={styles.grid2}>
                  <div className={`${styles.field} ${styles.full}`}>
                    <label>Loại hình kinh doanh <span className={styles.req}>*</span></label>
                    <div className={styles.types}>
                      {TYPES.map(([id, label]) => (
                        <button key={id} type="button" className={styles.typeBtn} aria-pressed={form.businessType === id} onClick={() => set("businessType", id)}>{label}</button>
                      ))}
                    </div>
                  </div>
                  <div className={`${styles.field} ${styles.full}`}>
                    <label htmlFor="p-name">Tên cơ sở / doanh nghiệp <span className={styles.req}>*</span></label>
                    <input id="p-name" className={styles.input} required minLength={3} maxLength={160} value={form.businessName} onChange={(e) => set("businessName", e.target.value)} />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="p-phone">Số điện thoại <span className={styles.req}>*</span></label>
                    <input id="p-phone" className={styles.input} required inputMode="tel" value={form.contactPhone} onChange={(e) => set("contactPhone", e.target.value)} />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="p-email">Email liên hệ</label>
                    <input id="p-email" className={styles.input} type="email" value={form.contactEmail} onChange={(e) => set("contactEmail", e.target.value)} />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="p-city">Tỉnh / thành phố <span className={styles.req}>*</span></label>
                    <input id="p-city" className={styles.input} required value={form.city} onChange={(e) => set("city", e.target.value)} placeholder="Đà Nẵng, Hội An, Huế…" />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="p-web">Website / fanpage</label>
                    <input id="p-web" className={styles.input} value={form.website} onChange={(e) => set("website", e.target.value)} placeholder="https://" />
                  </div>
                  <div className={`${styles.field} ${styles.full}`}>
                    <label htmlFor="p-addr">Địa chỉ</label>
                    <input id="p-addr" className={styles.input} value={form.address} onChange={(e) => set("address", e.target.value)} />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="p-legal">Tên pháp lý (nếu có)</label>
                    <input id="p-legal" className={styles.input} value={form.legalName} onChange={(e) => set("legalName", e.target.value)} />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="p-tax">Mã số thuế (nếu có)</label>
                    <input id="p-tax" className={styles.input} value={form.taxCode} onChange={(e) => set("taxCode", e.target.value)} />
                  </div>
                  <div className={`${styles.field} ${styles.full}`}>
                    <label htmlFor="p-note">Giới thiệu ngắn</label>
                    <textarea id="p-note" className={styles.textarea} maxLength={1000} value={form.note} onChange={(e) => set("note", e.target.value)} placeholder="Số phòng, điểm nổi bật, kinh nghiệm đón khách…" />
                  </div>
                </div>
                {error && <div className={styles.error}>{error}</div>}
                <div style={{ display: "flex", gap: 12, marginTop: 22, flexWrap: "wrap" }}>
                  <button type="submit" className={styles.btn} disabled={busy}>
                    <CheckCircle size={18} weight="fill" /> {busy ? "Đang gửi…" : application ? "Gửi lại đơn" : "Gửi đơn đăng ký"}
                  </button>
                  {editing && <button type="button" className={`${styles.btn} ${styles.ghost}`} onClick={() => setEditing(false)}>Hủy</button>}
                </div>
              </form>
            )}
          </div>
        </div>
      </section>
    </main>
  );
};

export default Partner;
