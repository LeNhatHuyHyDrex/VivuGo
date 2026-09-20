/**
 * VivuGo Admin — Dashboard Home (Phiên 14 foundation)
 * Full dashboard widgets built in later sessions.
 */
export default function AdminDashboardPage() {
  return (
    <div className="space-y-6">
      {/* Page header */}
      <div>
        <h1 className="text-2xl font-bold text-vivugo-neutral-900">Tong quan</h1>
        <p className="text-sm text-vivugo-neutral-500 mt-1">
          Chao mung den voi VivuGo Admin Dashboard.
        </p>
      </div>

      {/* Stats placeholder grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Nguoi dung', value: '--', color: 'text-vivugo-sky-500' },
          { label: 'Dia diem', value: '--', color: 'text-vivugo-teal-700' },
          { label: 'Doi tac', value: '--', color: 'text-vivugo-purple-500' },
          { label: 'Dat phong', value: '--', color: 'text-vivugo-gold-500' },
        ].map((stat) => (
          <div key={stat.label} className="card p-5">
            <p className="text-sm text-vivugo-neutral-500">{stat.label}</p>
            <p className={`text-3xl font-bold mt-1 ${stat.color}`}>{stat.value}</p>
          </div>
        ))}
      </div>

      {/* Placeholder notice */}
      <div className="card p-6 text-center">
        <p className="text-vivugo-neutral-500">
          Dashboard chi tiet se duoc xay dung trong cac phien sau (Phien 20-28).
          Hien tai foundation da bao gom: layout sidebar, design tokens, error/loading boundaries.
        </p>
      </div>
    </div>
  );
}
