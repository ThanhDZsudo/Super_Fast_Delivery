import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  Package,
  Plus,
  QrCode,
  Truck,
  Wallet,
} from 'lucide-react';
import { CustomerLayout } from '../../layouts/CustomerLayout';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import { formatVnd } from '../../utils/format';
import { SPEED_LABELS } from '../../domain/pricing';
import { KpiCard } from '../../components/ui/KpiCard';
import { OrderStatusBadge, ToneBadge } from '../../components/ui/StatusBadge';

export function CustomerDashboardPage() {
  const { state, currentUser } = useOmniLogiXStore();
  const [statusTab, setStatusTab] = useState<'ALL' | 'CREATED' | 'TRANSIT' | 'DELIVERING' | 'DELIVERED' | 'FAILED'>('ALL');

  const myOrders = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.role !== 'CUSTOMER') return state.orders;
    return state.orders.filter((o) => o.customerId === currentUser.id);
  }, [state.orders, currentUser]);

  const mySettlements = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.role !== 'CUSTOMER') return state.codSettlements;
    return state.codSettlements.filter((s) => s.customerId === currentUser.id);
  }, [state.codSettlements, currentUser]);

  const deliveredOrders = myOrders.filter((o) => o.status === 'DELIVERED');
  const pendingCodOrders = deliveredOrders.filter(
    (o) => o.codAmount > 0 && o.codSettlementId === null,
  );
  const grossPendingCod = pendingCodOrders.reduce((s, o) => s + o.codAmount, 0);
  const feePendingCod = pendingCodOrders.reduce(
    (s, o) => s + o.totalShippingFee,
    0,
  );
  const netPayout = Math.max(0, grossPendingCod - feePendingCod);
  const failedCount = myOrders.filter((o) => o.status === 'DELIVERY_FAILED').length;
  const deliveredRate =
    myOrders.length > 0
      ? ((deliveredOrders.length / myOrders.length) * 100).toFixed(1)
      : '0.0';

  const visibleOrders = useMemo(() => {
    return myOrders.filter((o) => {
      if (statusTab === 'CREATED') return o.status === 'CREATED' || o.status === 'PICKUP_REQUESTED';
      if (statusTab === 'TRANSIT')
        return ['IN_ORIGIN_HUB', 'LINEHAUL_IN_TRANSIT', 'IN_TRANSIT_HUB', 'IN_DEST_HUB'].includes(
          o.status,
        );
      if (statusTab === 'DELIVERING') return o.status === 'OUT_FOR_DELIVERY';
      if (statusTab === 'DELIVERED') return o.status === 'DELIVERED';
      if (statusTab === 'FAILED') return o.status === 'DELIVERY_FAILED';
      return true;
    });
  }, [myOrders, statusTab]);

  return (
    <CustomerLayout>
      <div className="space-y-5 p-6">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-6 py-4">
          <h1 className="text-xl font-extrabold text-[#0F172A]">
            Tổng quan vận hành &amp; Đối soát COD
          </h1>
          <div className="flex items-center gap-3">
            <span className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#475569]">
              01/12/2026 – {new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })}
            </span>
            <Link
              to="/portal/orders/create"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#F97316] px-4 text-xs font-bold text-white hover:bg-[#EA580C]"
            >
              <Plus className="h-4 w-4" />
              Tạo đơn mới
            </Link>
          </div>
        </header>

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <KpiCard
            title={
              currentUser?.role === 'CUSTOMER'
                ? 'Tổng vận đơn của bạn'
                : 'Tổng vận đơn hệ thống'
            }
            value={`${myOrders.length} đơn`}
            trendText={myOrders.length > 0 ? '+14%' : undefined}
            subtitle={
              myOrders.length === 0 ? 'Sẵn sàng tạo vận đơn đầu tiên' : undefined
            }
            icon={<Package className="h-4 w-4" />}
            accent="navy"
          />
          <KpiCard
            title="Tỷ lệ giao thành công"
            value={`${deliveredRate}%`}
            progressPct={Number(deliveredRate)}
            icon={<CheckCircle2 className="h-4 w-4 text-emerald-600" />}
            accent="green"
          />
          <KpiCard
            title="Số dư COD chờ đối soát"
            value={formatVnd(grossPendingCod)}
            subtitle={`${pendingCodOrders.length} đơn đã giao DELIVERED`}
            icon={<Wallet className="h-4 w-4 text-[#F97316]" />}
            accent="orange"
          />
          <KpiCard
            title="Đơn cần xử lý / Giao thất bại"
            value={`${failedCount} đơn`}
            subtitle="Theo dõi luồng hoàn & hẹn giao lại"
            icon={<Truck className="h-4 w-4 text-red-600" />}
            accent="red"
          />
        </div>

        {/* Middle Section: Quick Bulk Import + COD Wallet Summary */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs lg:col-span-7">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#0F172A]">
                Nhập vận đơn hàng loạt từ Excel / CSV (Tối đa 500 dòng)
              </h2>
              <Link
                to="/portal/orders/import"
                className="text-xs font-bold text-[#0F4C81] hover:underline"
              >
                Mở trình nhập đầy đủ →
              </Link>
            </div>
            <Link
              to="/portal/orders/import"
              className="mt-3 flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#0F4C81]/40 bg-[#EFF6FF] px-4 py-6 text-center transition hover:border-[#0F4C81]"
            >
              <FileSpreadsheet className="h-8 w-8 text-[#0F4C81]" />
              <div className="mt-2 text-xs font-bold text-[#0F172A]">
                Kéo thả tệp .xlsx / .csv có cột Mốc Tỉnh hoặc bấm để nhập hàng loạt
              </div>
              <div className="mt-2 flex gap-2">
                <ToneBadge tone="green">Tự động Batch Geocoding</ToneBadge>
                <ToneBadge tone="orange">Kiểm tra lỗi từng ô</ToneBadge>
              </div>
            </Link>
          </div>

          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs lg:col-span-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#0F172A]">
                Ví tiền thu hộ (COD) &amp; Đối soát
              </h2>
              <Link
                to="/portal/cod-settlements"
                className="text-xs font-bold text-[#C2410C] hover:underline"
              >
                Chi tiết Ví →
              </Link>
            </div>
            <div className="mt-3 rounded-xl bg-[#E8F1FA] p-4">
              <div className="text-xs font-medium text-[#0F4C81]">
                Tiền COD thực nhận kỳ tới (Net Payout)
              </div>
              <div className="mt-1 text-2xl font-extrabold text-[#0F4C81] tabular-nums">
                {formatVnd(netPayout)}
              </div>
              <div className="mt-2 flex justify-between border-t border-[#0F4C81]/15 pt-2 text-[11px] text-[#334155]">
                <span>Gross COD: {formatVnd(grossPendingCod)}</span>
                <span>Khấu trừ: -{formatVnd(feePendingCod)}</span>
              </div>
            </div>
            <div className="mt-3 space-y-2">
              {mySettlements.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#E2E8F0] px-3 py-3 text-center text-xs text-[#64748B]">
                  Chưa có phiên đối soát COD nào.
                </div>
              ) : (
                mySettlements.slice(0, 2).map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-bold text-[#0F172A]">{s.settlementCode}</span>
                      <span className="ml-2 text-[#64748B]">{s.cutoffDate}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <ToneBadge tone="green">Đã chi trả</ToneBadge>
                      <span className="font-bold tabular-nums">
                        {formatVnd(s.netPayoutAmount)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Bottom Orders Table */}
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center gap-2 border-b border-[#E2E8F0] pb-3">
            {[
              { id: 'ALL', label: `Tất cả (${myOrders.length})` },
              { id: 'CREATED', label: 'Mới tạo / Chờ lấy' },
              { id: 'TRANSIT', label: 'Đang trung chuyển' },
              { id: 'DELIVERING', label: 'Đang giao' },
              { id: 'DELIVERED', label: 'Đã giao' },
              { id: 'FAILED', label: `Giao thất bại (${failedCount})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setStatusTab(t.id as typeof statusTab)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                  statusTab === t.id
                    ? 'bg-[#0F4C81] text-white'
                    : 'bg-slate-100 text-[#475569] hover:bg-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                  <th className="py-2.5 pr-3">Mã vận đơn</th>
                  <th className="py-2.5 px-3">Tuyến Mốc Tỉnh</th>
                  <th className="py-2.5 px-3">Gói tốc độ</th>
                  <th className="py-2.5 px-3 text-right">Tiền COD</th>
                  <th className="py-2.5 px-3">Trạng thái</th>
                  <th className="py-2.5 pl-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {visibleOrders.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-10 text-center text-xs text-[#64748B]"
                    >
                      {myOrders.length === 0
                        ? 'Bạn chưa có vận đơn nào. Bấm "Tạo đơn mới" hoặc "Nhập Excel" để bắt đầu gửi hàng.'
                        : 'Không có vận đơn nào thuộc bộ lọc trạng thái hiện tại.'}
                    </td>
                  </tr>
                ) : (
                  visibleOrders.map((ord) => {
                  const oName = state.provinces.find((p) => p.id === ord.originProvinceId)?.name ?? '';
                  const dName = state.provinces.find((p) => p.id === ord.destProvinceId)?.name ?? '';
                  return (
                    <tr key={ord.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3 font-mono font-bold text-[#0F4C81]">
                        <Link to={`/portal/orders/${ord.id}`} className="hover:underline">
                          {ord.waybillCode}
                        </Link>
                      </td>
                      <td className="py-2.5 px-3 font-medium text-[#0F172A]">
                        {oName} → {dName}
                      </td>
                      <td className="py-2.5 px-3">
                        <ToneBadge tone="slate">{SPEED_LABELS[ord.serviceSpeed]}</ToneBadge>
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold tabular-nums">
                        {formatVnd(ord.codAmount)}
                      </td>
                      <td className="py-2.5 px-3">
                        <OrderStatusBadge status={ord.status} short />
                      </td>
                      <td className="py-2.5 pl-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Link
                            to={`/portal/orders/${ord.id}`}
                            title="Xem chi tiết & In QR"
                            className="rounded-lg border border-[#E2E8F0] p-1.5 text-[#0F4C81] hover:bg-slate-100"
                          >
                            <QrCode className="h-3.5 w-3.5" />
                          </Link>
                          <Link
                            to={`/tra-cuu/${ord.waybillCode}`}
                            title="Xem hành trình"
                            className="rounded-lg border border-[#E2E8F0] p-1.5 text-[#475569] hover:bg-slate-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </CustomerLayout>
  );
}
