import { Fragment, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, CreditCard, ShieldCheck, Wallet } from 'lucide-react';
import { CustomerLayout } from '../../layouts/CustomerLayout';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import { formatVnd, maskBankAccount } from '../../utils/format';
import { KpiCard } from '../../components/ui/KpiCard';
import { ToneBadge } from '../../components/ui/StatusBadge';
import { Modal } from '../../components/ui/Modal';

export function CustomerCodPage() {
  const { state, currentUser, currentCustomerProfile, payInvoiceOnline } =
    useOmniLogiXStore();

  const [tab, setTab] = useState<'SETTLEMENTS' | 'PENDING_COD' | 'INVOICES'>('SETTLEMENTS');

  const isCustomer = currentUser?.role === 'CUSTOMER';
  const b2bProfile = isCustomer
    ? currentCustomerProfile
    : (currentCustomerProfile ??
      state.customerProfiles.find((c) => c.tier === 'ENTERPRISE') ??
      state.customerProfiles[0]);

  const myOrders = useMemo(() => {
    if (!currentUser) return [];
    if (!isCustomer) return state.orders;
    return state.orders.filter((o) => o.customerId === currentUser.id);
  }, [state.orders, currentUser, isCustomer]);

  const mySettlements = useMemo(() => {
    if (!currentUser) return [];
    if (!isCustomer) return state.codSettlements;
    return state.codSettlements.filter((s) => s.customerId === currentUser.id);
  }, [state.codSettlements, currentUser, isCustomer]);

  const myInvoices = useMemo(() => {
    if (!currentUser) return [];
    if (!isCustomer) return state.invoices;
    return state.invoices.filter((i) => i.customerId === currentUser.id);
  }, [state.invoices, currentUser, isCustomer]);

  const [expandedId, setExpandedId] = useState<string | null>(
    mySettlements[0]?.id ?? null,
  );
  const [payModal, setPayModal] = useState<'VNPAY' | 'MOMO' | null>(null);
  const [payNotice, setPayNotice] = useState<string | null>(null);

  const pendingCodOrders = myOrders.filter(
    (o) => o.status === 'DELIVERED' && o.codAmount > 0 && o.codSettlementId === null,
  );
  const pendingCodTotal = pendingCodOrders.reduce((s, o) => s + o.codAmount, 0);
  const paidCodTotal = mySettlements.reduce(
    (s, c) => s + c.netPayoutAmount,
    0,
  );
  const unpaidInvoice = myInvoices.find((i) => i.status === 'UNPAID');
  const debtLimit = b2bProfile?.creditLimit ?? 0;
  const currentDebt = b2bProfile?.currentDebt ?? 0;
  const debtPct = debtLimit > 0 ? Math.round((currentDebt / debtLimit) * 100) : 0;

  const handleConfirmGateway = () => {
    if (!unpaidInvoice || !payModal) return;
    const res = payInvoiceOnline(unpaidInvoice.id, payModal);
    if (res.ok) {
      setPayNotice(
        `Đã thanh toán hóa đơn ${unpaidInvoice.invoiceCode} qua ${payModal} Sandbox (Xác thực HMAC-SHA512 thành công)!`,
      );
      setPayModal(null);
    }
  };

  return (
    <CustomerLayout>
      <div className="space-y-5 p-6">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-6 py-4">
          <h1 className="text-xl font-extrabold text-[#0F172A]">
            Ví Tiền Thu Hộ (COD), Công nợ B2B &amp; Thanh toán Cước
          </h1>
          <div className="flex items-center gap-2 text-xs">
            <span className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 font-medium text-[#334155]">
              Tài khoản nhận COD:{' '}
              <strong>
                {b2bProfile?.bankAccountNumber && b2bProfile.bankAccountNumber !== '—'
                  ? `${b2bProfile.bankName} • ${maskBankAccount(b2bProfile.bankAccountNumber)}`
                  : 'Chưa liên kết ngân hàng'}
              </strong>
            </span>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <KpiCard
            title="Tổng COD chưa đối soát (Chờ chi trả)"
            value={formatVnd(pendingCodTotal)}
            subtitle={`${pendingCodOrders.length} đơn DELIVERED chờ chốt kỳ`}
            accent="orange"
            icon={<Wallet className="h-4 w-4 text-[#F97316]" />}
          />
          <KpiCard
            title="Tổng tiền COD đã chi trả"
            value={formatVnd(paidCodTotal)}
            subtitle={`Qua ${mySettlements.length} phiên đối soát đã chuyển khoản`}
            accent="green"
            icon={<ShieldCheck className="h-4 w-4 text-emerald-600" />}
          />
          <KpiCard
            title="Hạn mức công nợ tháng B2B (MONTHLY_DEBT)"
            value={
              debtLimit > 0
                ? `${formatVnd(currentDebt)} / ${formatVnd(debtLimit)}`
                : '0 ₫'
            }
            progressPct={debtPct}
            subtitle={
              debtLimit > 0
                ? `Còn khả dụng: ${formatVnd(Math.max(0, debtLimit - currentDebt))}`
                : 'Chỉ áp dụng cho Hạng Doanh nghiệp B2B'
            }
            accent="navy"
            icon={<CreditCard className="h-4 w-4 text-[#0F4C81]" />}
          />
        </div>

        {payNotice && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
            {payNotice}
          </div>
        )}

        {/* Payment Gateway Banner */}
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs">
          <div>
            <h2 className="text-sm font-bold text-[#0F172A]">
              Thanh toán cước vận chuyển &amp; Tất toán công nợ B2B trực tuyến
            </h2>
            <p className="mt-0.5 text-xs text-[#475569]">
              {unpaidInvoice
                ? `Đang có hóa đơn ${unpaidInvoice.invoiceCode} (${formatVnd(unpaidInvoice.amount)}). Xác thực chữ ký HMAC-SHA512 tức thì.`
                : 'Tất cả hóa đơn công nợ B2B đã được thanh toán đầy đủ.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={!unpaidInvoice}
              onClick={() => setPayModal('VNPAY')}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0F4C81] px-4 text-xs font-bold text-white hover:bg-[#0B3A63] disabled:opacity-40"
            >
              <CreditCard className="h-4 w-4" />
              Thanh toán qua VNPay Sandbox
            </button>
            <button
              type="button"
              disabled={!unpaidInvoice}
              onClick={() => setPayModal('MOMO')}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#A50064] px-4 text-xs font-bold text-white hover:opacity-90 disabled:opacity-40"
            >
              Thanh toán qua Ví MoMo
            </button>
            <button
              type="button"
              onClick={() => setTab('INVOICES')}
              className="h-10 rounded-xl border border-[#CBD5E1] px-4 text-xs font-semibold text-[#334155]"
            >
              Xem danh sách hóa đơn
            </button>
          </div>
        </section>

        {/* Bottom Ledger Tabs */}
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
            <button
              type="button"
              onClick={() => setTab('SETTLEMENTS')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                tab === 'SETTLEMENTS' ? 'bg-[#0F4C81] text-white' : 'bg-slate-100 text-[#475569]'
              }`}
            >
              Lịch sử phiên đối soát COD ({mySettlements.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('PENDING_COD')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                tab === 'PENDING_COD' ? 'bg-[#0F4C81] text-white' : 'bg-slate-100 text-[#475569]'
              }`}
            >
              Đơn hàng chờ đối soát ({pendingCodOrders.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('INVOICES')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                tab === 'INVOICES' ? 'bg-[#0F4C81] text-white' : 'bg-slate-100 text-[#475569]'
              }`}
            >
              Hóa đơn &amp; VNPay/MoMo ({myInvoices.length})
            </button>
          </div>

          {tab === 'SETTLEMENTS' && (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E8F0] text-[#64748B]">
                  <tr>
                    <th className="py-2.5 pr-2">Mã phiên</th>
                    <th className="px-2 py-2.5">Ngày chốt</th>
                    <th className="px-2 py-2.5">Số đơn</th>
                    <th className="px-2 py-2.5 text-right">Tổng COD (Gross)</th>
                    <th className="px-2 py-2.5 text-right">Khấu trừ cước</th>
                    <th className="px-2 py-2.5 text-right">Thực nhận (Net)</th>
                    <th className="px-2 py-2.5">Mã NH</th>
                    <th className="pl-2 py-2.5">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {mySettlements.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-xs text-[#64748B]">
                        Chưa có phiên đối soát COD nào được ghi nhận cho tài khoản này.
                      </td>
                    </tr>
                  ) : (
                    mySettlements.map((s) => {
                    const expanded = expandedId === s.id;
                    const linkedOrders = myOrders.filter((o) =>
                      s.orderIds.includes(o.id),
                    );
                    return (
                      <Fragment key={s.id}>
                        <tr
                          onClick={() => setExpandedId(expanded ? null : s.id)}
                          className="cursor-pointer hover:bg-slate-50"
                        >
                          <td className="py-2.5 pr-2 font-mono font-bold text-[#0F4C81]">
                            <span className="inline-flex items-center gap-1">
                              {expanded ? (
                                <ChevronDown className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" />
                              )}
                              {s.settlementCode}
                            </span>
                          </td>
                          <td className="px-2 py-2.5">{s.cutoffDate}</td>
                          <td className="px-2 py-2.5">{s.orderIds.length} đơn</td>
                          <td className="px-2 py-2.5 text-right tabular-nums">
                            {formatVnd(s.grossCodAmount)}
                          </td>
                          <td className="px-2 py-2.5 text-right text-red-600 tabular-nums">
                            -{formatVnd(s.totalFeeDeducted)}
                          </td>
                          <td className="px-2 py-2.5 text-right font-extrabold text-[#0F4C81] tabular-nums">
                            {formatVnd(s.netPayoutAmount)}
                          </td>
                          <td className="px-2 py-2.5 font-mono text-[11px]">{s.bankRef}</td>
                          <td className="pl-2 py-2.5">
                            <ToneBadge tone="green">Đã chi trả</ToneBadge>
                          </td>
                        </tr>
                        {expanded && (
                          <tr key={`${s.id}-sub`} className="bg-[#FFF7ED]/50">
                            <td colSpan={8} className="px-6 py-2.5 text-[11px] text-[#334155]">
                              {linkedOrders.map((lo) => (
                                <div key={lo.id} className="flex justify-between py-0.5">
                                  <span>
                                    <strong>{lo.waybillCode}</strong> • {lo.receiverName}
                                  </span>
                                  <span>
                                    COD: {formatVnd(lo.codAmount)} • Cước: -
                                    {formatVnd(lo.totalShippingFee)} • Thực nhận:{' '}
                                    <strong className="text-emerald-700">
                                      {formatVnd(lo.codAmount - lo.totalShippingFee)}
                                    </strong>
                                  </span>
                                </div>
                              ))}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'PENDING_COD' && (
            <div className="mt-3 space-y-2 text-xs">
              {pendingCodOrders.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#E2E8F0] px-4 py-8 text-center text-[#64748B]">
                  Chưa có đơn hàng thu hộ COD nào đang chờ chốt kỳ đối soát.
                </div>
              ) : (
                pendingCodOrders.map((o) => (
                <div
                  key={o.id}
                  className="flex items-center justify-between rounded-xl border border-[#E2E8F0] px-4 py-2.5"
                >
                  <div>
                    <strong className="font-mono text-[#0F4C81]">{o.waybillCode}</strong>
                    <span className="ml-2 text-[#475569]">{o.receiverName}</span>
                  </div>
                  <div className="flex items-center gap-4 tabular-nums">
                    <span>COD: {formatVnd(o.codAmount)}</span>
                    <span className="text-red-600">Cước: -{formatVnd(o.totalShippingFee)}</span>
                    <ToneBadge tone="amber">Chờ chốt kỳ</ToneBadge>
                  </div>
                </div>
              ))
              )}
            </div>
          )}

          {tab === 'INVOICES' && (
            <div className="mt-3 space-y-2 text-xs">
              {myInvoices.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#E2E8F0] px-4 py-8 text-center text-[#64748B]">
                  Tài khoản chưa phát sinh hóa đơn công nợ B2B nào.
                </div>
              ) : (
                myInvoices.map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-center justify-between rounded-xl border border-[#E2E8F0] px-4 py-3"
                >
                  <div>
                    <strong className="font-mono text-[#0F4C81]">{inv.invoiceCode}</strong>
                    <span className="ml-2 text-[#475569]">{inv.periodLabel}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold tabular-nums">{formatVnd(inv.amount)}</span>
                    {inv.status === 'PAID' ? (
                      <ToneBadge tone="green">
                        Đã thanh toán ({inv.paymentGateway}) • HMAC ✓
                      </ToneBadge>
                    ) : (
                      <ToneBadge tone="red">Chưa thanh toán</ToneBadge>
                    )}
                  </div>
                </div>
              ))
              )}
            </div>
          )}
        </section>
      </div>

      <Modal
        open={Boolean(payModal && unpaidInvoice)}
        onClose={() => setPayModal(null)}
        title={`Cổng thanh toán ${payModal ?? ''} Sandbox (HMAC-SHA512)`}
        subtitle="Mô phỏng IPN thanh toán công nợ B2B trực tuyến"
        maxWidthClass="max-w-md"
      >
        {unpaidInvoice && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <div className="text-[#475569]">Hóa đơn tất toán:</div>
              <div className="mt-1 text-base font-bold text-[#0F4C81]">
                {unpaidInvoice.invoiceCode}
              </div>
              <div className="mt-2 text-xl font-extrabold text-[#EA580C]">
                {formatVnd(unpaidInvoice.amount)}
              </div>
            </div>
            <button
              type="button"
              onClick={handleConfirmGateway}
              className="h-11 w-full rounded-xl bg-emerald-600 text-sm font-bold text-white hover:bg-emerald-700"
            >
              Xác nhận thanh toán IPN thành công
            </button>
          </div>
        )}
      </Modal>
    </CustomerLayout>
  );
}
