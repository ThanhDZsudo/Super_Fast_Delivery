import { useState } from 'react';
import { CheckCircle2, MapPin, Plus, Trash2 } from 'lucide-react';
import { CustomerLayout } from '../../layouts/CustomerLayout';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import { FieldError } from '../../components/ui/FieldError';
import { RequiredMark } from '../../components/ui/FormLabel';
import { VN_PHONE_REGEX, VN_PHONE_MESSAGE, errorInputClass } from '../../validation/schemas';
import { AddressPinMap } from '../../components/portal/AddressPinMap';
import { ToneBadge } from '../../components/ui/StatusBadge';
import { ProvinceWardSlashInput } from '../../components/shared/ProvinceWardSlashInput';

const GOOGLE_PLACES_MOCK = [
  { street: '144 Xuân Thủy, Dịch Vọng Hậu, Cầu Giấy, Hà Nội', ward: 'Dịch Vọng Hậu, Cầu Giấy', lat: 21.036842, lng: 105.782419, provinceId: 'prov-hn' },
  { street: '52 Nguyễn Văn Cừ, Gia Thụy, Long Biên, Hà Nội', ward: 'Gia Thụy, Long Biên', lat: 21.0451, lng: 105.8752, provinceId: 'prov-hn' },
  { street: '123 Lê Duẩn, Hải Châu 1, Hải Châu, Đà Nẵng', ward: 'Hải Châu 1, Hải Châu', lat: 16.0714, lng: 108.2194, provinceId: 'prov-dn' },
];

export function AddressesPage() {
  const {
    state,
    currentUser,
    saveAddress,
    deleteAddress,
    setDefaultAddress,
  } = useOmniLogiXStore();

  const custId = currentUser?.id ?? '';
  const addresses = custId
    ? state.savedAddresses.filter((a) => a.customerId === custId)
    : [];
  const firstAddr = addresses[0];

  const [editingId, setEditingId] = useState<string | undefined>(firstAddr?.id);
  const [label, setLabel] = useState(firstAddr?.label ?? '');
  const [contactName, setContactName] = useState(
    firstAddr?.contactName ?? currentUser?.fullName ?? '',
  );
  const [phone, setPhone] = useState(firstAddr?.phone ?? currentUser?.phone ?? '');
  const [provinceId, setProvinceId] = useState(firstAddr?.provinceId ?? 'prov-hn');
  const [ward, setWard] = useState(firstAddr?.ward ?? '');
  const [streetAddress, setStreetAddress] = useState(
    firstAddr?.streetAddress ?? '',
  );
  const [lat, setLat] = useState(firstAddr?.lat ?? 21.036842);
  const [lng, setLng] = useState(firstAddr?.lng ?? 105.782419);
  const [isDefault, setIsDefault] = useState(firstAddr?.isDefault ?? true);
  const [showSuggest, setShowSuggest] = useState(false);
  const [locationSlashQuery, setLocationSlashQuery] = useState('');
  const [addrErrors, setAddrErrors] = useState<Record<string, string>>({});
  const [addrSubmitted, setAddrSubmitted] = useState(false);

  const selectedProv =
    state.provinces.find((p) => p.id === provinceId) ?? state.provinces[0];

  const validateAddressFields = (lbl: string, ph: string, st: string) => {
    const errs: Record<string, string> = {};
    if (lbl.trim().length < 2) errs.label = 'Tên gợi nhớ tối thiểu 2 ký tự';
    if (!VN_PHONE_REGEX.test(ph.trim())) errs.phone = VN_PHONE_MESSAGE;
    if (st.trim().length < 5) errs.streetAddress = 'Địa chỉ chi tiết tối thiểu 5 ký tự';
    return errs;
  };

  const handleLoadNew = () => {
    setEditingId(undefined);
    setLabel('');
    setContactName('');
    setPhone('');
    setStreetAddress('');
    setIsDefault(false);
    setAddrErrors({});
    setAddrSubmitted(false);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setAddrSubmitted(true);
    const errs = validateAddressFields(label || contactName, phone, streetAddress);
    setAddrErrors(errs);
    if (Object.keys(errs).length > 0) {
      const firstKey = Object.keys(errs)[0];
      document.getElementById(`addr-${firstKey}`)?.focus();
      return;
    }
    saveAddress({
      id: editingId,
      customerId: custId,
      label: (label || contactName).trim(),
      contactName: (contactName || label).trim(),
      phone: phone.trim(),
      provinceId,
      ward: ward.trim(),
      streetAddress: streetAddress.trim(),
      lat,
      lng,
      isDefault,
    });
  };

  return (
    <CustomerLayout>
      <div className="space-y-4 p-6">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-6 py-4">
          <div>
            <h1 className="text-xl font-extrabold text-[#0F172A]">
              Sổ địa chỉ lấy / giao hàng chuẩn Google Maps
            </h1>
            <p className="text-xs text-[#475569]">
              Chuẩn hóa Mốc Tỉnh/Thành phố &amp; tọa độ (lat, lng) cho tạo đơn nhanh và Import Excel
            </p>
          </div>
          <button
            type="button"
            onClick={handleLoadNew}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#F97316] px-4 text-xs font-bold text-white hover:bg-[#EA580C]"
          >
            <Plus className="h-4 w-4" />
            Thêm địa chỉ mới
          </button>
        </header>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* LEFT 48% */}
          <div className="space-y-4 lg:col-span-6">
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
              <div className="mb-3 flex items-center justify-between text-xs font-bold text-[#0F172A]">
                <span>Danh sách địa chỉ đã lưu ({addresses.length})</span>
                <span className="text-[#64748B]">Tối đa 20 địa chỉ</span>
              </div>
              <div className="space-y-2.5">
                {addresses.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#CBD5E1] p-6 text-center text-xs text-[#64748B]">
                    Bạn chưa lưu địa chỉ kho lấy hàng nào. Hãy điền biểu mẫu bên dưới để thêm địa chỉ đầu tiên.
                  </div>
                ) : (
                  addresses.map((a) => {
                  const pName =
                    state.provinces.find((p) => p.id === a.provinceId)?.name ?? '';
                  const active = a.id === editingId;
                  return (
                    <div
                      key={a.id}
                      onClick={() => {
                        setEditingId(a.id);
                        setLabel(a.label);
                        setContactName(a.contactName);
                        setPhone(a.phone);
                        setProvinceId(a.provinceId);
                        setWard(a.ward);
                        setStreetAddress(a.streetAddress);
                        setLat(a.lat);
                        setLng(a.lng);
                        setIsDefault(a.isDefault);
                      }}
                      className={`cursor-pointer rounded-xl border p-3 text-xs transition ${
                        active
                          ? 'border-[#0F4C81] bg-[#EFF6FF]'
                          : 'border-[#E2E8F0] bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 font-bold text-[#0F172A]">
                          <span>{a.label}</span>
                          {a.isDefault ? (
                            <ToneBadge tone="orange">Địa chỉ lấy mặc định</ToneBadge>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDefaultAddress(a.id);
                              }}
                              className="text-[11px] font-semibold text-[#0F4C81] hover:underline"
                            >
                              Đặt làm mặc định
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          aria-label="Xóa địa chỉ"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteAddress(a.id);
                          }}
                          className="rounded p-1 text-[#64748B] hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[#475569]">
                        <span>
                          {a.contactName} • {a.phone}
                        </span>
                        <ToneBadge tone="navy">Mốc Tỉnh: {pName}</ToneBadge>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-[#475569]">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          {a.streetAddress}
                        </span>
                        <span className="inline-flex items-center gap-0.5 font-mono text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" />
                          {a.lat.toFixed(4)}, {a.lng.toFixed(4)}
                        </span>
                      </div>
                    </div>
                  );
                })
                )}
              </div>
            </div>

            <form
              noValidate
              onSubmit={handleSave}
              className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs"
            >
              <h2 className="text-xs font-bold text-[#0F4C81]">
                Thêm / Chỉnh sửa địa chỉ chuẩn Google Places
              </h2>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#475569]">
                  Tìm nhanh Tỉnh/Thành phố / Phường/Xã/Thị xã
                </label>
                <ProvinceWardSlashInput
                  provinces={state.provinces}
                  hubs={state.hubs}
                  value={locationSlashQuery}
                  onChange={setLocationSlashQuery}
                  onSelectSuggestion={(sug) => {
                    setProvinceId(sug.provinceId);
                    if (sug.ward) {
                      setWard(sug.ward);
                    }
                    const matchedHub = state.hubs.find(
                      (h) =>
                        h.active &&
                        h.provinceId === sug.provinceId &&
                        (!sug.ward || h.district === sug.ward),
                    );
                    if (matchedHub) {
                      setLat(matchedHub.lat);
                      setLng(matchedHub.lng);
                    }
                  }}
                  placeholder="Gõ Tỉnh/TP / Phường/Xã (VD: Hà Nội / Gia Thụy)..."
                  inputClassName="h-9"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#475569]">
                    Tên gợi nhớ / Kho
                    <RequiredMark />
                  </label>
                  <input
                    id="addr-label"
                    value={label}
                    onBlur={() => {
                      const errs = validateAddressFields(label, phone, streetAddress);
                      setAddrErrors((p) => ({ ...p, label: errs.label ?? '' }));
                    }}
                    onChange={(e) => {
                      setLabel(e.target.value);
                      if (addrSubmitted) {
                        setAddrErrors(validateAddressFields(e.target.value, phone, streetAddress));
                      }
                    }}
                    className={`h-9 w-full rounded-lg border px-2.5 text-xs focus:outline-hidden ${errorInputClass(Boolean(addrErrors.label))}`}
                  />
                  <FieldError message={addrErrors.label || undefined} />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#475569]">
                    Số điện thoại
                    <RequiredMark />
                  </label>
                  <input
                    id="addr-phone"
                    value={phone}
                    onBlur={() => {
                      const errs = validateAddressFields(label, phone, streetAddress);
                      setAddrErrors((p) => ({ ...p, phone: errs.phone ?? '' }));
                    }}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      if (addrSubmitted) {
                        setAddrErrors(validateAddressFields(label, e.target.value, streetAddress));
                      }
                    }}
                    className={`h-9 w-full rounded-lg border px-2.5 text-xs focus:outline-hidden ${errorInputClass(Boolean(addrErrors.phone))}`}
                  />
                  <FieldError message={addrErrors.phone || undefined} />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#475569]">
                    Mốc Tỉnh/Thành phố
                    <RequiredMark />
                  </label>
                  <select
                    value={provinceId}
                    onChange={(e) => setProvinceId(e.target.value)}
                    className="h-9 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs"
                  >
                    {state.provinces.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#475569]">
                    Phường / Xã / Khu vực
                  </label>
                  <input
                    value={ward}
                    onChange={(e) => setWard(e.target.value)}
                    className="h-9 w-full rounded-lg border border-[#CBD5E1] px-2.5 text-xs"
                  />
                </div>
              </div>

              <div className="relative">
                <label className="mb-1 block text-[11px] font-medium text-[#475569]">
                  Địa chỉ chi tiết (Google Places Autocomplete)
                  <RequiredMark />
                </label>
                <input
                  id="addr-streetAddress"
                  value={streetAddress}
                  onFocus={() => setShowSuggest(true)}
                  onBlur={() => {
                    setTimeout(() => setShowSuggest(false), 180);
                    const errs = validateAddressFields(label, phone, streetAddress);
                    setAddrErrors((p) => ({ ...p, streetAddress: errs.streetAddress ?? '' }));
                  }}
                  onChange={(e) => {
                    setStreetAddress(e.target.value);
                    if (addrSubmitted) {
                      setAddrErrors(validateAddressFields(label, phone, e.target.value));
                    }
                  }}
                  className={`h-9 w-full rounded-lg border px-2.5 text-xs focus:outline-hidden ${errorInputClass(Boolean(addrErrors.streetAddress))}`}
                />
                <FieldError message={addrErrors.streetAddress || undefined} />
                {showSuggest && (
                  <div className="absolute z-20 mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white py-1 shadow-lg">
                    {GOOGLE_PLACES_MOCK.map((g) => (
                      <button
                        key={g.street}
                        type="button"
                        onMouseDown={() => {
                          setStreetAddress(g.street);
                          setWard(g.ward);
                          setProvinceId(g.provinceId);
                          setLat(g.lat);
                          setLng(g.lng);
                          setShowSuggest(false);
                        }}
                        className="flex w-full items-center justify-between px-3 py-1.5 text-left text-xs hover:bg-[#EFF6FF]"
                      >
                        <span>{g.street}</span>
                        <span className="text-[10px] text-[#64748B]">Google Places</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                <div className="rounded-lg bg-[#F8FAFC] px-2.5 py-1.5 text-[#334155]">
                  Vĩ độ (Lat): <strong>{lat.toFixed(6)}</strong>
                </div>
                <div className="rounded-lg bg-[#F8FAFC] px-2.5 py-1.5 text-[#334155]">
                  Kinh độ (Lng): <strong>{lng.toFixed(6)}</strong>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#334155]">
                  <input
                    type="checkbox"
                    checked={isDefault}
                    onChange={(e) => setIsDefault(e.target.checked)}
                  />
                  Đặt làm địa chỉ lấy hàng mặc định
                </label>
                <button
                  type="submit"
                  className="h-9 rounded-xl bg-[#0F4C81] px-5 text-xs font-bold text-white hover:bg-[#0B3A63]"
                >
                  Lưu địa chỉ
                </button>
              </div>
            </form>
          </div>

          {/* RIGHT 52% Pin Map */}
          <div className="lg:col-span-6">
            <AddressPinMap
              provinceName={selectedProv.name}
              streetAddress={streetAddress}
              lat={lat}
              lng={lng}
              onChangeCoords={(la, ln) => {
                setLat(la);
                setLng(ln);
              }}
            />
          </div>
        </div>
      </div>
    </CustomerLayout>
  );
}
