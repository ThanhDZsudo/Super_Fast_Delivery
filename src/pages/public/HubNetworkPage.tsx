import { memo, useCallback, useDeferredValue, useMemo, useState } from 'react';
import { Clock, LocateFixed, MapPin, Navigation } from 'lucide-react';
import { PublicLayout } from '../../layouts/PublicLayout';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import {
  extractDistrictsForProvince,
  filterHubs,
  requestAccurateUserLocation,
  sortHubsByDistance,
} from '../../components/maps/hubFilter';
import { VietnamHubMap } from '../../components/maps/VietnamHubMap';
import { ProvinceWardSlashInput } from '../../components/shared/ProvinceWardSlashInput';
import type { Hub } from '../../types/domain';

const PAGE_SIZE = 24;

const HubListCard = memo(function HubListCard({
  hub,
  active,
  distKm,
  onSelect,
}: {
  hub: Hub;
  active: boolean;
  distKm?: number;
  onSelect: (id: string) => void;
}) {
  return (
    <div
      onClick={() => onSelect(hub.id)}
      className={`cursor-pointer rounded-[12px] border p-3.5 transition ${
        active
          ? 'border-[#FDBA74] bg-[#FFF7F3]'
          : 'border-[#E4E4E7] bg-white hover:border-[#CBD5E1]'
      }`}
    >
      <h3 className="line-clamp-2 text-[14px] leading-snug font-bold text-[#18181B]">
        {hub.name}
      </h3>
      <div className="mt-1.5 flex items-start gap-1.5 text-[12.5px] leading-snug text-[#52525B]">
        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#71717A]" />
        <span>{hub.address}</span>
      </div>
      <div className="mt-1 flex items-center gap-1.5 text-xs text-[#71717A]">
        <Clock className="h-3.5 w-3.5 shrink-0" />
        <span>{hub.workingHours}</span>
      </div>

      <div className="my-2.5 border-t border-dashed border-[#E4E4E7]" />

      <div className="flex items-center justify-between">
        {typeof distKm === 'number' ? (
          <span className="text-[11px] font-semibold text-[#52525B]">
            Cách {distKm} km
          </span>
        ) : (
          <span />
        )}
        <a
          href={`https://www.google.com/maps/dir/?api=1&destination=${hub.lat},${hub.lng}`}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-1 text-xs font-bold text-[#C2410C] hover:underline"
        >
          Chỉ đường
          <Navigation className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
});

export function HubNetworkPage() {
  const { state } = useOmniLogiXStore();

  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [provinceId, setProvinceId] = useState<string>('ALL');
  const [district, setDistrict] = useState<string>('ALL');
  const [selectedHubId, setSelectedHubId] = useState<string | null>(null);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [gpsError, setGpsError] = useState<boolean>(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [listWindow, setListWindow] = useState<{ key: string; limit: number }>({
    key: '',
    limit: PAGE_SIZE,
  });

  const activeHubs = useMemo(
    () => state.hubs.filter((h) => h.active),
    [state.hubs],
  );

  const districts = useMemo(
    () => extractDistrictsForProvince(state.hubs, provinceId),
    [state.hubs, provinceId],
  );

  const filteredHubs = useMemo(() => {
    const list = filterHubs(
      state.hubs,
      {
        query: deferredQuery,
        provinceId,
        district,
      },
      state.provinces,
    );
    if (userLocation) {
      const sorted = sortHubsByDistance(
        list,
        userLocation.lat,
        userLocation.lng,
        10,
      );
      return sorted.map((s) => s.hub);
    }
    return list;
  }, [state.hubs, state.provinces, deferredQuery, provinceId, district, userLocation]);

  const filterKey = `${deferredQuery}|${provinceId}|${district}|${userLocation?.lat ?? ''}`;
  const visibleCount = listWindow.key === filterKey ? listWindow.limit : PAGE_SIZE;

  const visibleHubs = useMemo(
    () => filteredHubs.slice(0, visibleCount),
    [filteredHubs, visibleCount],
  );

  const distanceLookup = useMemo(() => {
    const map = new Map<string, number>();
    if (!userLocation) return map;
    for (const item of sortHubsByDistance(
      state.hubs,
      userLocation.lat,
      userLocation.lng,
      state.hubs.length,
    )) {
      map.set(item.hub.id, item.distanceKm);
    }
    return map;
  }, [state.hubs, userLocation]);

  const filteredIdSet = useMemo(
    () => new Set(filteredHubs.map((h) => h.id)),
    [filteredHubs],
  );

  const selectedProvince = state.provinces.find((p) => p.id === provinceId);

  const handleUseMyLocation = async () => {
    setLocatingGps(true);
    setGpsError(false);
    setGpsStatus('Đang lấy định vị GPS chính xác từ thiết bị...');
    const res = await requestAccurateUserLocation();
    setLocatingGps(false);
    if (res.ok && res.coords) {
      setProvinceId('ALL');
      setDistrict('ALL');
      setSelectedHubId(null);
      setUserLocation({ lat: res.coords.lat, lng: res.coords.lng });
      setGpsStatus(res.message);
      return;
    }
    setGpsError(true);
    setGpsStatus(res.message);
  };

  const handleClearFilters = useCallback(() => {
    setQuery('');
    setProvinceId('ALL');
    setDistrict('ALL');
    setUserLocation(null);
    setGpsStatus(null);
    setGpsError(false);
    setSelectedHubId(null);
  }, []);

  const handleListScroll = (e: React.UIEvent<HTMLDivElement>) => {
    if (visibleCount >= filteredHubs.length) return;
    const target = e.currentTarget;
    if (target.scrollHeight - target.scrollTop - target.clientHeight < 80) {
      setListWindow({
        key: filterKey,
        limit: Math.min(filteredHubs.length, visibleCount + PAGE_SIZE),
      });
    }
  };

  return (
    <PublicLayout hideFooter>
      <div className="relative h-[calc(100vh-64px)] w-full overflow-hidden">
        {/* Full-bleed Vietnam-only GHN-style GPU-clustered Map */}
        <VietnamHubMap
          allHubs={activeHubs}
          filteredHubIds={filteredIdSet}
          selectedHubId={selectedHubId}
          onSelectHub={setSelectedHubId}
          userLocation={userLocation}
          mode="ghn"
        />

        {/* Floating White 380px Search & Post Office Panel (strictly modeled after GHN) */}
        <aside className="absolute top-4 bottom-4 left-4 z-10 flex w-[380px] flex-col overflow-hidden rounded-[12px] bg-white shadow-[0_8px_28px_rgba(16,24,40,0.16),0_2px_6px_rgba(16,24,40,0.08)]">
          <div className="space-y-2.5 px-5 pt-5 pb-3">
            <h1 className="text-[20px] leading-7 font-bold text-[#0F4C81]">
              Tra cứu bưu cục
            </h1>

            <ProvinceWardSlashInput
              provinces={state.provinces}
              hubs={state.hubs}
              value={query}
              onChange={(nextVal) => {
                setQuery(nextVal);
                if (nextVal.includes('/')) {
                  setProvinceId('ALL');
                  setDistrict('ALL');
                }
                setSelectedHubId(null);
              }}
              onSelectSuggestion={(sug) => {
                setProvinceId(sug.provinceId);
                setDistrict(sug.ward ?? 'ALL');
                setSelectedHubId(null);
              }}
              onClear={() => {
                setProvinceId('ALL');
                setDistrict('ALL');
                setSelectedHubId(null);
              }}
              placeholder="Tìm theo tên, địa chỉ bưu cục hoặc Tỉnh/TP / Phường/Xã (VD: Hà Nội / Gia Thụy)..."
              inputClassName="text-sm"
            />

            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Tỉnh/Thành phố"
                value={provinceId}
                onChange={(e) => {
                  const val = e.target.value;
                  setProvinceId(val);
                  setDistrict('ALL');
                  setSelectedHubId(null);
                }}
                className="h-10 rounded-lg border border-[#E4E4E7] bg-white px-2.5 text-xs font-medium text-[#18181B] focus:border-[#0F4C81] focus:outline-hidden"
              >
                <option value="ALL">Tất cả tỉnh/thành</option>
                {state.provinces.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Phường/Xã / Khu vực"
                disabled={provinceId === 'ALL'}
                value={district}
                onChange={(e) => {
                  setDistrict(e.target.value);
                  setSelectedHubId(null);
                }}
                className="h-10 rounded-lg border border-[#E4E4E7] bg-white px-2.5 text-xs font-medium text-[#18181B] disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-[#A1A1AA]"
              >
                <option value="ALL">Tất cả phường/xã / khu vực</option>
                {districts.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              disabled={locatingGps}
              onClick={handleUseMyLocation}
              className="flex h-9 w-full items-center justify-center gap-2 rounded-full border border-[#D4D4D8] bg-white text-xs font-semibold text-[#0F4C81] hover:bg-slate-50 disabled:opacity-60"
            >
              <LocateFixed className={`h-3.5 w-3.5 text-[#F97316] ${locatingGps ? 'animate-spin' : ''}`} />
              {locatingGps ? 'Đang lấy định vị...' : 'Vị trí của tôi'}
            </button>

            {gpsStatus && (
              <div className={`space-y-1 text-[11px] font-medium ${gpsError ? 'text-[#B91C1C]' : 'text-[#0F4C81]'}`}>
                <p>{gpsStatus}</p>
                {gpsError && (
                  <button
                    type="button"
                    onClick={() => {
                      setProvinceId('ALL');
                      setDistrict('ALL');
                      setUserLocation({ lat: 21.0368, lng: 105.7824 });
                      setGpsError(false);
                      setGpsStatus('Đang dùng tọa độ mẫu Cầu Giấy, Hà Nội (21.0368, 105.7824).');
                    }}
                    className="font-bold text-[#C2410C] underline"
                  >
                    Dùng thử vị trí mẫu Cầu Giấy, Hà Nội
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between border-y border-[#E4E4E7] px-5 py-2.5 text-xs">
            <span className="font-medium text-[#52525B]">
              {filteredHubs.length} bưu cục
              {selectedProvince ? ` · ${selectedProvince.name}` : ''}
            </span>
            <button
              type="button"
              onClick={handleClearFilters}
              className="font-semibold text-[#C2410C] hover:underline"
            >
              Xoá bộ lọc
            </button>
          </div>

          <div
            onScroll={handleListScroll}
            className="thin-scroll flex-1 space-y-3 overflow-y-auto px-5 py-3.5"
          >
            {filteredHubs.length === 0 ? (
              <div className="rounded-xl border border-[#E4E4E7] p-6 text-center text-xs text-[#71717A]">
                Không tìm thấy bưu cục phù hợp bộ lọc hiện tại.
              </div>
            ) : (
              <>
                {visibleHubs.map((hub) => (
                  <HubListCard
                    key={hub.id}
                    hub={hub}
                    active={hub.id === selectedHubId}
                    distKm={distanceLookup.get(hub.id)}
                    onSelect={setSelectedHubId}
                  />
                ))}
                {visibleCount < filteredHubs.length && (
                  <button
                    type="button"
                    onClick={() =>
                      setListWindow({
                        key: filterKey,
                        limit: Math.min(
                          filteredHubs.length,
                          visibleCount + PAGE_SIZE,
                        ),
                      })
                    }
                    className="w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] py-2.5 text-xs font-semibold text-[#0F4C81] hover:bg-slate-100"
                  >
                    Hiển thị thêm ({filteredHubs.length - visibleCount} bưu cục nữa)
                  </button>
                )}
              </>
            )}
          </div>
        </aside>
      </div>
    </PublicLayout>
  );
}
