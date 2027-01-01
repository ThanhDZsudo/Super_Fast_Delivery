import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Download, FileSpreadsheet, RotateCcw, UploadCloud } from 'lucide-react';
import { CustomerLayout } from '../../layouts/CustomerLayout';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import {
  createSampleDemoImportRows,
  downloadErrorRowsXlsx,
  downloadSampleTemplateXlsx,
  parseAndValidateOrderRows,
  parseOrderSpreadsheetFile,
  type ImportParseResult,
} from '../../utils/excelImport';
import { formatVnd } from '../../utils/format';
import { ToneBadge } from '../../components/ui/StatusBadge';
import { PageLoadingScreen } from '../../components/ui/PageLoadingScreen';
import { VEHICLE_LABELS } from '../../domain/pricing';

const EMPTY_IMPORT_RESULT: ImportParseResult = {
  rows: [],
  validCount: 0,
  errorCount: 0,
  totalEstimatedFee: 0,
  totalCodAmount: 0,
};

export function BulkImportPage() {
  const {
    state,
    currentUser,
    currentCustomerProfile,
    bulkCreateOrders,
  } = useOmniLogiXStore();
  const navigate = useNavigate();

  const tier = currentCustomerProfile?.tier ?? 'SHOP';

  const [fileName, setFileName] = useState('');
  const [parseResult, setParseResult] = useState<ImportParseResult>(EMPTY_IMPORT_RESULT);
  const [filterTab, setFilterTab] = useState<'ALL' | 'VALID' | 'ERROR'>('ALL');
  const [fileError, setFileError] = useState<string | null>(null);
  const [createdCount, setCreatedCount] = useState<number | null>(null);
  const [isParsingFile, setIsParsingFile] = useState(false);

  const visibleRows = useMemo(() => {
    return parseResult.rows.filter((r) => {
      if (filterTab === 'VALID') return r.errors.length === 0;
      if (filterTab === 'ERROR') return r.errors.length > 0;
      return true;
    });
  }, [parseResult.rows, filterTab]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileError(null);
    setCreatedCount(null);
    setIsParsingFile(true);
    try {
      const result = await parseOrderSpreadsheetFile(
        file,
        state.provinces,
        state.pricingRules,
        state.surchargeConfigs,
        tier,
      );
      setFileName(file.name);
      setParseResult(result);
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'Lỗi đọc tệp Excel/CSV.');
    } finally {
      setIsParsingFile(false);
    }
  };

  const handleLoadSamplePreview = () => {
    setFileError(null);
    setCreatedCount(null);
    setFileName('don_hang_mau_kiem_thu.xlsx');
    setParseResult(
      parseAndValidateOrderRows(
        createSampleDemoImportRows(),
        state.provinces,
        state.pricingRules,
        state.surchargeConfigs,
        tier,
      ),
    );
  };

  const handleClearFile = () => {
    setFileName('');
    setParseResult(EMPTY_IMPORT_RESULT);
    setFileError(null);
    setCreatedCount(null);
    setFilterTab('ALL');
  };

  const defaultAddr = currentUser?.id
    ? (state.savedAddresses.find((a) => a.customerId === currentUser.id && a.isDefault) ??
      state.savedAddresses.find((a) => a.customerId === currentUser.id))
    : undefined;

  const handleCreateValid = () => {
    const validRows = parseResult.rows.filter((r) => r.errors.length === 0);
    if (validRows.length === 0) return;

    const inputs = validRows.map((r) => ({
      originProvinceId: r.originProvinceId!,
      destProvinceId: r.destProvinceId!,
      senderName: currentUser?.fullName ?? 'Khách hàng Super Fast',
      senderPhone: currentUser?.phone ?? '0900000000',
      senderAddress: defaultAddr?.streetAddress ?? 'Địa chỉ mặc định của người gửi',
      receiverName: r.receiverName,
      receiverPhone: r.receiverPhone,
      receiverAddress: r.receiverAddress,
      lengthCm: r.lengthCm,
      widthCm: r.widthCm,
      heightCm: r.heightCm,
      actualWeightKg: r.actualWeightKg,
      cargoType: r.cargoType,
      serviceSpeed: r.serviceSpeed,
      deliveryModel: 'DOOR_TO_DOOR' as const,
      feePayer: 'SENDER' as const,
      vehicleType: r.vehicleType,
      pricingModel: 'ZONE_WEIGHT' as const,
      declaredValue: r.declaredValue,
      codAmount: r.codAmount,
    }));
    const res = bulkCreateOrders(inputs);
    if (res.ok && res.data) {
      setCreatedCount(res.data.length);
    } else {
      setFileError(res.error || 'Không thể tạo đơn hàng loạt. Vui lòng kiểm tra giới hạn hoặc dữ liệu.');
    }
  };

  return (
    <CustomerLayout>
      <div className="space-y-4 p-6">
        {/* Header + 3-Step Stepper */}
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white px-6 py-4">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-extrabold text-[#0F172A]">
              Nhập vận đơn Đường bộ hàng loạt (Excel / CSV)
            </h1>
            <ToneBadge tone="navy">Dành cho Hạng SHOP &amp; B2B • Tối đa 500 dòng/lần</ToneBadge>
          </div>
          <div className="flex items-center gap-4 text-xs font-semibold">
            <span
              className={`inline-flex items-center gap-1.5 ${
                parseResult.rows.length > 0 ? 'text-emerald-700' : 'text-[#C2410C]'
              }`}
            >
              {parseResult.rows.length > 0 ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#F97316] text-[11px] text-white">
                  1
                </span>
              )}
              1. Tải mẫu &amp; Upload
            </span>
            <span className="text-[#CBD5E1]">›</span>
            <span
              className={`inline-flex items-center gap-1.5 ${
                createdCount
                  ? 'text-emerald-700'
                  : parseResult.rows.length > 0
                    ? 'text-[#C2410C]'
                    : 'text-[#64748B]'
              }`}
            >
              {parseResult.rows.length > 0 && !createdCount && (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#F97316] text-[11px] text-white">
                  2
                </span>
              )}
              Kiểm tra Mốc Tỉnh &amp; Báo giá
            </span>
            <span className="text-[#CBD5E1]">›</span>
            <span className={createdCount ? 'text-emerald-700' : 'text-[#64748B]'}>
              3. Tạo đơn &amp; In nhãn
            </span>
          </div>
        </header>

        {/* Upload & Template Bar */}
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[#0F4C81] bg-[#EFF6FF] px-4 text-xs font-semibold text-[#0F4C81] hover:bg-[#DBEAFE]">
              <UploadCloud className="h-4 w-4" />
              <span>
                {fileName || 'Chưa có tệp nào được chọn'}
              </span>
              <span className="underline">Chọn tệp .xlsx / .csv</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={handleFileChange}
              />
            </label>
            {parseResult.rows.length > 0 ? (
              <>
                <div className="rounded-lg bg-[#EFF6FF] px-3 py-2 text-xs font-medium text-[#0F4C81]">
                  ✓ Đã chuẩn hóa {parseResult.validCount}/{parseResult.rows.length} tọa độ &amp; ánh xạ Mốc Tỉnh
                </div>
                <button
                  type="button"
                  onClick={handleClearFile}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#CBD5E1] px-3 text-xs font-semibold text-[#475569] hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Xóa tệp
                </button>
              </>
            ) : (
              <span className="text-xs text-[#64748B]">
                Hệ thống không tự chèn dữ liệu giả — chỉ hiển thị khi bạn tải tệp lên.
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLoadSamplePreview}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#CBD5E1] px-3.5 text-xs font-semibold text-[#475569] hover:bg-slate-50"
            >
              Xem thử dữ liệu mẫu
            </button>
            <button
              type="button"
              onClick={downloadSampleTemplateXlsx}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#0F4C81] px-4 text-xs font-bold text-[#0F4C81] hover:bg-[#EFF6FF]"
            >
              <Download className="h-4 w-4" />
              Tải file mẫu chuẩn (.xlsx)
            </button>
          </div>
        </section>

        {isParsingFile && (
          <PageLoadingScreen
            variant="inline"
            label="Đang đọc & chuẩn hóa dữ liệu Excel (tối đa 500 dòng)..."
          />
        )}

        {fileError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
            {fileError}
          </div>
        )}

        {createdCount !== null && (
          <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
            <span>✓ Đã tạo thành công {createdCount} vận đơn hợp lệ vào hệ thống!</span>
            <button
              type="button"
              onClick={() => navigate('/portal/orders')}
              className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white"
            >
              Xem danh sách đơn vừa tạo →
            </button>
          </div>
        )}

        {/* Filter Tabs + Totals */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFilterTab('ALL')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                filterTab === 'ALL' ? 'bg-[#0F4C81] text-white' : 'bg-white text-[#475569] border border-[#E2E8F0]'
              }`}
            >
              Tất cả ({parseResult.rows.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('VALID')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                filterTab === 'VALID'
                  ? 'bg-emerald-600 text-white'
                  : 'border border-emerald-200 bg-emerald-50 text-emerald-700'
              }`}
            >
              Dòng hợp lệ ({parseResult.validCount})
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('ERROR')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                filterTab === 'ERROR'
                  ? 'bg-red-600 text-white'
                  : 'border border-red-200 bg-red-50 text-red-700'
              }`}
            >
              Dòng lỗi cần sửa ({parseResult.errorCount})
            </button>
          </div>
          <div className="text-xs font-semibold text-[#0F172A]">
            Tổng cước {parseResult.validCount} đơn hợp lệ:{' '}
            <span className="text-[#0F4C81]">{formatVnd(parseResult.totalEstimatedFee)}</span> •
            Tổng COD: <span className="text-[#C2410C]">{formatVnd(parseResult.totalCodAmount)}</span>
          </div>
        </div>

        {/* 10-Column Compact Validation Table (zero clipping at 1440px) */}
        <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
          <table className="w-full text-left text-[11.5px]">
            <thead className="bg-[#F1F5F9] text-[#334155]">
              <tr>
                <th className="py-2.5 pl-3 pr-2">Dòng</th>
                <th className="px-2 py-2.5">Người nhận</th>
                <th className="px-2 py-2.5">SĐT</th>
                <th className="px-2 py-2.5">Mốc Tỉnh đến</th>
                <th className="px-2 py-2.5">Địa chỉ chi tiết</th>
                <th className="px-2 py-2.5">KT &amp; KL</th>
                <th className="px-2 py-2.5">Phương tiện</th>
                <th className="px-2 py-2.5 text-right">COD</th>
                <th className="px-2 py-2.5 text-right">Cước dự kiến</th>
                <th className="py-2.5 pr-3 pl-2">Trạng thái &amp; Lý do lỗi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-6 py-12 text-center">
                    <div className="mx-auto max-w-md space-y-2">
                      <FileSpreadsheet className="mx-auto h-9 w-9 text-[#94A3B8]" />
                      <div className="text-sm font-bold text-[#0F172A]">
                        Chưa có tệp Excel / CSV nào được tải lên
                      </div>
                      <p className="text-xs leading-relaxed text-[#64748B]">
                        Vui lòng chọn tệp <code>.xlsx</code> hoặc <code>.csv</code> từ máy tính của bạn (hoặc tải file mẫu chuẩn về điền đơn) để bắt đầu kiểm tra Mốc Tỉnh và ước tính cước.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                visibleRows.map((row) => {
                const hasError = row.errors.length > 0;
                return (
                  <tr key={row.rowNumber} className={hasError ? 'bg-red-50/45' : ''}>
                    <td className="py-2.5 pl-3 pr-2 font-semibold text-[#64748B]">
                      Dòng {row.rowNumber}
                    </td>
                    <td className="px-2 py-2.5 font-medium text-[#0F172A]">
                      {row.receiverName}
                    </td>
                    <td className="px-2 py-2.5">
                      <span
                        className={
                          row.errorFields.includes('receiverPhone')
                            ? 'rounded border border-red-400 bg-red-100 px-1.5 py-0.5 font-semibold text-red-700'
                            : ''
                        }
                      >
                        {row.receiverPhone}
                      </span>
                    </td>
                    <td className="px-2 py-2.5">
                      <span
                        className={
                          row.errorFields.includes('destProvince')
                            ? 'rounded border border-red-400 bg-red-100 px-1.5 py-0.5 font-semibold text-red-700'
                            : 'font-semibold text-emerald-700'
                        }
                      >
                        {row.destProvinceText}
                        {!row.errorFields.includes('destProvince') ? ' ✓' : ''}
                      </span>
                    </td>
                    <td className="max-w-[160px] truncate px-2 py-2.5 text-[#475569]">
                      {row.receiverAddress}
                    </td>
                    <td className="px-2 py-2.5 tabular-nums">
                      {row.lengthCm}×{row.widthCm}×{row.heightCm} • {row.actualWeightKg}kg
                    </td>
                    <td className="px-2 py-2.5">
                      <span
                        className={
                          row.errorFields.includes('vehicleType')
                            ? 'rounded border border-red-400 bg-red-100 px-1.5 py-0.5 font-semibold text-red-700'
                            : ''
                        }
                      >
                        {VEHICLE_LABELS[row.vehicleType]}
                      </span>
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums">
                      <span
                        className={
                          row.errorFields.includes('codAmount')
                            ? 'rounded border border-red-400 bg-red-100 px-1.5 py-0.5 font-semibold text-red-700'
                            : ''
                        }
                      >
                        {formatVnd(row.codAmount)}
                      </span>
                    </td>
                    <td className="px-2 py-2.5 text-right font-bold tabular-nums">
                      {hasError ? '—' : formatVnd(row.estimatedFee)}
                    </td>
                    <td className="py-2.5 pr-3 pl-2">
                      {hasError ? (
                        <ToneBadge tone="red">{row.errors[0]}</ToneBadge>
                      ) : (
                        <ToneBadge tone="green">Hợp lệ</ToneBadge>
                      )}
                    </td>
                  </tr>
                );
              })
              )}
            </tbody>
          </table>
        </div>

        {/* Sticky Bottom Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-5 py-3.5 shadow-sm">
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={parseResult.errorCount === 0}
              onClick={() => downloadErrorRowsXlsx(parseResult.rows)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-red-300 px-4 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-40"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Xuất {parseResult.errorCount} dòng lỗi ra Excel (.xlsx)
            </button>
          </div>
          <button
            type="button"
            disabled={parseResult.validCount === 0}
            onClick={handleCreateValid}
            className="h-10 rounded-xl bg-[#F97316] px-6 text-xs font-bold text-white hover:bg-[#EA580C] disabled:opacity-40"
          >
            Xác nhận tạo {parseResult.validCount} đơn hợp lệ &amp; Đồng bộ
          </button>
        </div>
      </div>
    </CustomerLayout>
  );
}
