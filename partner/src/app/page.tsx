/**
 * VivuGo Partner — Home (Phiên 14 foundation)
 */
export default function PartnerHomePage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-vivugo-neutral-900">Partner Portal</h1>
        <p className="text-sm text-vivugo-neutral-500 mt-1">
          Quan ly luu tru, dat phong va claim dia diem tren VivuGo.
        </p>
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: 'Luu tru cua toi', desc: 'Quan ly phong, gia, kha nang', href: '/partner/listings', icon: '\u{1F3E8}' },
          { label: 'Hop thu dat phong', desc: 'Xem va xu ly yeu cau dat phong', href: '/partner/booking-inbox', icon: '\u{1F4EC}' },
          { label: 'Claim dia diem', desc: 'Khai bao so huu hoac quan ly dia diem', href: '/partner/claim', icon: '\u{1F4CD}' },
        ].map((action) => (
          <a key={action.href} href={action.href} className="card-interactive p-5 group">
            <span className="text-2xl block mb-2" aria-hidden="true">{action.icon}</span>
            <h3 className="font-semibold text-vivugo-neutral-900 group-hover:text-vivugo-teal-700 transition-colors">{action.label}</h3>
            <p className="text-sm text-vivugo-neutral-500 mt-1">{action.desc}</p>
          </a>
        ))}
      </div>

      <div className="card p-6 text-center">
        <p className="text-vivugo-neutral-500">
          Partner portal chi tiet se duoc xay dung trong cac phien sau (Phien 20-28).
          Foundation hien tai: layout, design tokens, navigation.
        </p>
      </div>
    </div>
  );
}
