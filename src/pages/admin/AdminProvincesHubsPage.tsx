import { useMemo, useState } from 'react';
import { MapPin, Plus } from 'lucide-react';
import { AdminLayout } from '../../layouts/AdminLayout';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import type { HubType, Region } from '../../types/domain';
import { VietnamHubMap } from '../../components/maps/VietnamHubMap';
import { ToneBadge } from '../../components/ui/StatusBadge';
import { Modal } from '../../components/ui/Modal';
import { FieldError } from '../../components/ui/FieldError';
import { RequiredMark } from '../../components/ui/FormLabel';
import { errorInputClass } from '../../validation/schemas';
import {
  parseLocationSlashQuery,
  resolveSlashProvinceIds,
} from '../../utils/locationSlashSearch';
import { removeAccents } from '../../utils/format';

export function AdminProvincesHubsPage() {
  const { state, upsertHub, updateProvince } = useOmniLogiXStore();

  const [tab, setTab] = useState<'PROVINCES' | 'HUBS'>('PROVINCES');
  const [regionFilter, setRegionFilter] = useState<'ALL' | Region>('ALL');
  const [search, setSearch] = useState('');
  const [selectedHubId, setSelectedHubId] = useState<string | null>(
    state.hubs[0]?.id ?? null,
  );
  const [hubModalOpen, setHubModalOpen] = useState(false);
  const [hubTableLimit, setHubTableLimit] = useState(50);

  const [newHubCode, setNewHubCode] = useState('HUB-HN-09');
  const [newHubName, setNewHubName] = useState('Bưu cục Mới Tây Hồ');
  const [newHubType, setNewHubType] = useState<HubType>('POST_OFFICE');
  const [newHubProvId, setNewHubProvId] = useState('prov-hn');
  const [newHubDistrict, setNewHubDistrict] = useState('Phường Tây Hồ');
  const [newHubAddress, setNewHubAddress] = useState('210 Lạc Long Quân, Phường Tây Hồ, Hà Nội');
  const [hubErrors, setHubErrors] = useState<Record<string, string>>({});

  const filteredProvinces = useMemo(() => {
    const parsed = parseLocationSlashQuery(search);
    const provQuery = parsed.hasSlash ? parsed.rawProvinceQuery : search.trim();
    const matchedIds = provQuery
      ? new Set(resolveSlashProvinceIds(state.provinces, provQuery))
      : null;
    const normQ = removeAccents(provQuery);
    return state.provinces.filter((p) => {
      if (regionFilter !== 'ALL' && p.region !== regionFilter) return false;
      if (
        normQ &&
        !removeAccents(p.name).includes(normQ) &&
        !removeAccents(p.code).includes(normQ) &&
        !(matchedIds && matchedIds.has(p.id))
      ) {
        return false;
      }
      return true;
    });
  }, [state.provinces, regionFilter, search]);

  const filteredHubs = useMemo(() => {
    const parsed = parseLocationSlashQuery(search);
    const slashProvIds =
      parsed.hasSlash && parsed.rawProvinceQuery
        ? new Set(resolveSlashProvinceIds(state.provinces, parsed.rawProvinceQuery))
        : null;
    const slashWard = removeAccents(parsed.rawWardQuery);
    const q = removeAccents(search);
    const provIdsInRegion = new Set(
      state.provinces
        .filter((p) => regionFilter === 'ALL' || p.region === regionFilter)
        .map((p) => p.id),
    );
    return state.hubs.filter((h) => {
      if (!provIdsInRegion.has(h.provinceId)) return false;
      if (parsed.hasSlash) {
        if (slashProvIds && !slashProvIds.has(h.provinceId)) return false;
        if (slashWard) {
          const wardHay = removeAccents(`${h.district} ${h.address} ${h.name} ${h.hubCode}`);
          if (!wardHay.includes(slashWard)) return false;
        }
        return true;
      }
      if (
        q &&
        !removeAccents(`${h.name} ${h.hubCode} ${h.provinceName} ${h.district} ${h.address}`).includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [state.hubs, state.provinces, regionFilter, search]);

  const filteredHubIdSet = useMemo(
    () => new Set(filteredHubs.map((h) => h.id)),
    [filteredHubs],
  );

  const handleSaveHub = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (newHubCode.trim().length < 3) errs.code = 'Mã Bưu cục tối thiểu 3 ký tự';
    if (newHubName.trim().length < 5) errs.name = 'Tên Kho / Bưu cục tối thiểu 5 ký tự';
    if (newHubAddress.trim().length < 5) errs.address = 'Địa chỉ Bưu cục tối thiểu 5 ký tự';
    setHubErrors(errs);
    if (Object.keys(errs).length > 0) {
      const first = Object.keys(errs)[0];
      document.getElementById(`hub-new-${first}`)?.focus();
      return;
    }
    const prov =
      state.provinces.find((p) => p.id === newHubProvId) ?? state.provinces[0];
    upsertHub({
      hubCode: newHubCode.trim(),
      name: newHubName.trim(),
      hubType: newHubType,
      provinceId: prov.id,
      provinceName: prov.name,
      district: newHubDistrict.trim(),
      address: newHubAddress.trim(),
      lat: prov.centerLat,
      lng: prov.centerLng,
      workingHours: '07:30 - 21:00',
      active: true,
    });
    setHubModalOpen(false);
    setTab('HUBS');
  };

  return (
    <AdminLayout>
      <div className="space-y-5 p-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white px-6 py-4 shadow-xs">
          <div>
            <h1 className="text-xl font-extrabold text-[#0F172A]">
              Quản trị 34 Mốc Tỉnh/Thành phố (25 Tỉnh, 9 TP TW) &amp; Mạng lưới Kho – Bưu cục Thực tế
            </h1>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Đồng bộ tọa độ Kho tổng, Bưu cục &amp; Vùng Hải đảo (Hoàng Sa / Trường Sa — Việt Nam) với công cụ tính cước và Bản đồ công khai.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setHubModalOpen(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#F97316] px-4 text-xs font-bold text-white shadow-xs hover:bg-[#EA580C]"
          >
            <Plus className="h-4 w-4" />
            Thêm Kho / Bưu cục mới
          </button>
        </header>

        {/* Tabs + Region Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-5 py-3 shadow-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('PROVINCES')}
              className={`rounded-full px-4 py-1.5 text-xs font-bold ${
                tab === 'PROVINCES'
                  ? 'bg-[#0B3A63] text-white'
                  : 'bg-slate-100 text-[#475569]'
              }`}
            >
              34 Mốc Tỉnh/Thành phố (2026)
            </button>
            <button
              type="button"
              onClick={() => setTab('HUBS')}
              className={`rounded-full px-4 py-1.5 text-xs font-bold ${
                tab === 'HUBS'
                  ? 'bg-[#0B3A63] text-white'
                  : 'bg-slate-100 text-[#475569]'
              }`}
            >
              Mạng lưới Kho &amp; Bưu cục ({state.hubs.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['ALL', 'Toàn quốc'],
                ['NORTH', 'Miền Bắc'],
                ['CENTRAL', 'Miền Trung'],
                ['SOUTH', 'Miền Nam'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setRegionFilter(k)}
                className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                  regionFilter === k
                    ? 'bg-[#EFF6FF] text-[#0F4C81] border border-[#BFDBFE]'
                    : 'bg-slate-50 text-[#64748B]'
                }`}
              >
                {label}
              </button>
            ))}
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Lọc Tỉnh/TP / Phường/Xã hoặc Bưu cục..."
              className="h-8 w-56 rounded-lg border border-[#CBD5E1] px-3 text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* LEFT 55%: Data Table */}
          <section className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs lg:col-span-6">
            <div className="max-h-[560px] overflow-y-auto">
              {tab === 'PROVINCES' ? (
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                    <tr>
                      <th className="py-2.5 pl-4 pr-2">Mã</th>
                      <th className="px-2 py-2.5">Mốc Tỉnh / Thành phố</th>
                      <th className="px-2 py-2.5">Miền</th>
                      <th className="px-2 py-2.5">Vùng Hải đảo / Vùng xa</th>
                      <th className="px-2 py-2.5 pr-4 text-right">Cấu hình</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {filteredProvinces.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="py-2.5 pl-4 pr-2 font-mono font-bold text-[#0F4C81]">
                          {p.code}
                        </td>
                        <td className="px-2 py-2.5 font-semibold text-[#0F172A]">
                          {p.name}
                        </td>
                        <td className="px-2 py-2.5">{p.region}</td>
                        <td className="px-2 py-2.5">
                          <ToneBadge tone={p.isRemote ? 'amber' : 'green'}>
                            {p.isRemote ? 'REMOTE' : 'Tiêu chuẩn'}
                          </ToneBadge>
                        </td>
                        <td className="py-2.5 pr-4 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              updateProvince(p.id, {
                                isRemote: !p.isRemote,
                              })
                            }
                            className="rounded-lg border border-[#CBD5E1] px-2.5 py-1 text-[11px] font-semibold text-[#0F4C81] hover:bg-[#EFF6FF]"
                          >
                            Đổi vùng REMOTE
                          </button>
                        </td>
                      </tr>
                    ))}
                    {hubTableLimit < filteredHubs.length && (
                      <tr>
                        <td colSpan={4} className="px-4 py-3 text-center">
                          <button
                            type="button"
                            onClick={() => setHubTableLimit((n) => n + 50)}
                            className="rounded-lg border border-[#CBD5E1] px-4 py-1.5 text-xs font-bold text-[#0F4C81] hover:bg-slate-50"
                          >
                            Hiển thị thêm ({filteredHubs.length - hubTableLimit} điểm nữa)
                          </button>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                    <tr>
                      <th className="py-2.5 pl-4 pr-2">Mã Hub</th>
                      <th className="px-2 py-2.5">Tên Kho / Bưu cục</th>
                      <th className="px-2 py-2.5">Mốc Tỉnh</th>
                      <th className="px-2 py-2.5 pr-4">Loại</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {filteredHubs.slice(0, hubTableLimit).map((h) => (
                      <tr
                        key={h.id}
                        onClick={() => setSelectedHubId(h.id)}
                        className={`cursor-pointer ${
                          selectedHubId === h.id
                            ? 'bg-[#FFF7ED]'
                            : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-2.5 pl-4 pr-2 font-mono font-bold text-[#0F4C81]">
                          {h.hubCode}
                        </td>
                        <td className="px-2 py-2.5">
                          <div className="font-semibold text-[#0F172A]">
                            {h.name}
                          </div>
                          <div className="text-[11px] text-[#64748B]">
                            {h.address}
                          </div>
                        </td>
                        <td className="px-2 py-2.5">{h.provinceName}</td>
                        <td className="py-2.5 pr-4">
                          <ToneBadge
                            tone={
                              h.hubType === 'PROVINCIAL_HUB' ? 'navy' : 'orange'
                            }
                          >
                            {h.hubType === 'PROVINCIAL_HUB'
                              ? 'Kho tổng Tỉnh'
                              : 'Bưu cục'}
                          </ToneBadge>
                        </td>
                      </tr>
                    ))}
                    {hubTableLimit < filteredHubs.length && (
                      <tr>
                        <td colSpan={4} className="px-4 py-3 text-center">
                          <button
                            type="button"
                            onClick={() => setHubTableLimit((n) => n + 50)}
                            className="rounded-lg border border-[#CBD5E1] px-4 py-1.5 text-xs font-bold text-[#0F4C81] hover:bg-slate-50"
                          >
                            Hiển thị thêm ({filteredHubs.length - hubTableLimit} điểm nữa)
                          </button>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </section>

          {/* RIGHT 45%: Vietnam Hub Map with Hoang Sa / Truong Sa */}
          <section className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs lg:col-span-6">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-xs font-bold text-[#0F172A]">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[#F97316]" />
                Bản đồ Toàn vẹn Lãnh thổ &amp; Mạng lưới Kho Việt Nam
              </span>
              <span className="text-[#64748B]">
                Hiển thị {filteredHubs.length} điểm bưu cục
              </span>
            </div>
            <div className="h-[520px]">
              <VietnamHubMap
                allHubs={state.hubs}
                filteredHubIds={filteredHubIdSet}
                selectedHubId={selectedHubId}
                onSelectHub={setSelectedHubId}
                mode="admin"
              />
            </div>
          </section>
        </div>

        <Modal
          open={hubModalOpen}
          onClose={() => setHubModalOpen(false)}
          title="Thêm Kho Tổng hoặc Bưu cục Mới"
        >
          <form noValidate onSubmit={handleSaveHub} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-semibold">
                  Mã Bưu cục
                  <RequiredMark />
                </label>
                <input
                  id="hub-new-code"
                  value={newHubCode}
                  onChange={(e) => setNewHubCode(e.target.value)}
                  className={`h-9 w-full rounded-lg border px-3 font-mono font-bold focus:outline-hidden ${errorInputClass(Boolean(hubErrors.code))}`}
                />
                <FieldError message={hubErrors.code} />
              </div>
              <div>
                <label className="mb-1 block font-semibold">
                  Loại điểm
                  <RequiredMark />
                </label>
                <select
                  value={newHubType}
                  onChange={(e) => setNewHubType(e.target.value as HubType)}
                  className="h-9 w-full rounded-lg border border-[#CBD5E1] px-2"
                >
                  <option value="POST_OFFICE">Bưu cục (Post Office)</option>
                  <option value="PROVINCIAL_HUB">Kho tổng Tỉnh</option>
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block font-semibold">
                Tên Kho / Bưu cục
                <RequiredMark />
              </label>
              <input
                id="hub-new-name"
                value={newHubName}
                onChange={(e) => setNewHubName(e.target.value)}
                className={`h-9 w-full rounded-lg border px-3 focus:outline-hidden ${errorInputClass(Boolean(hubErrors.name))}`}
              />
              <FieldError message={hubErrors.name} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-semibold">
                  Mốc Tỉnh/TP
                  <RequiredMark />
                </label>
                <select
                  value={newHubProvId}
                  onChange={(e) => setNewHubProvId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[#CBD5E1] px-2"
                >
                  {state.provinces.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Phường / Xã / Khu vực</label>
                <input
                  value={newHubDistrict}
                  onChange={(e) => setNewHubDistrict(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[#CBD5E1] px-3"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block font-semibold">
                Địa chỉ chi tiết
                <RequiredMark />
              </label>
              <input
                id="hub-new-address"
                value={newHubAddress}
                onChange={(e) => setNewHubAddress(e.target.value)}
                className={`h-9 w-full rounded-lg border px-3 focus:outline-hidden ${errorInputClass(Boolean(hubErrors.address))}`}
              />
              <FieldError message={hubErrors.address} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setHubModalOpen(false)}
                className="h-9 rounded-lg border border-[#CBD5E1] px-4 font-semibold"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="h-9 rounded-lg bg-[#0F4C81] px-5 font-bold text-white"
              >
                Lưu &amp; Kích hoạt
              </button>
            </div>
          </form>
        </Modal>
      </div>
    </AdminLayout>
  );
}
