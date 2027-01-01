import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  CheckCircle2,
  FileCheck2,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  ShieldPlus,
  Store,
  Truck,
  Unlock,
  UserPlus,
  Warehouse,
  X,
} from 'lucide-react';
import { AdminLayout } from '../../layouts/AdminLayout';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import type {
  AccountStatus,
  AdminPermission,
  CustomerTier,
  ManagedRegion,
  RoadVehicleType,
  User,
} from '../../types/domain';
import { VEHICLE_LABELS } from '../../domain/pricing';
import {
  formatVnd,
  maskBankAccount,
  maskLicenseNumber,
  maskTaxCode,
} from '../../utils/format';
import { ToneBadge } from '../../components/ui/StatusBadge';
import { KpiCard } from '../../components/ui/KpiCard';
import { FieldError } from '../../components/ui/FieldError';
import { RequiredMark } from '../../components/ui/FormLabel';
import { PageLoadingScreen } from '../../components/ui/PageLoadingScreen';
import { getAuthToken } from '../../services/apiClient';
import {
  ADMIN_PERMISSION_OPTIONS,
  REGION_OPTIONS,
  createInternalAccountSchema,
  createSubAdminSchema,
  errorInputClass,
  governanceReasonSchema,
  type CreateInternalAccountFormValues,
  type CreateSubAdminFormValues,
  type GovernanceReasonFormValues,
} from '../../validation/schemas';

const VEHICLE_TYPES: RoadVehicleType[] = [
  'MOTORBIKE',
  'VAN',
  'TRUCK_2T',
  'TRUCK_5T',
  'TRUCK_CONTAINER',
];

type GovernanceTab = 'DRIVER' | 'OPERATIONS_STAFF' | 'CUSTOMER' | 'SUB_ADMIN';

export function AdminFleetDriversPage() {
  const {
    state,
    currentUser,
    hasPermission,
    approveUserAccount,
    toggleUserLockAccount,
    createInternalAccount,
    createSubAdmin,
    updateSubAdmin,
    syncAdminGovernanceFromBackend,
  } = useOmniLogiXStore();

  const canManageDrivers = Boolean(
    currentUser?.isSuperAdmin || hasPermission('MANAGE_DRIVERS'),
  );
  const canManageStaff = Boolean(
    currentUser?.isSuperAdmin || hasPermission('MANAGE_STAFF'),
  );
  const canViewCustomers = Boolean(
    currentUser?.isSuperAdmin ||
      hasPermission('MANAGE_COD') ||
      hasPermission('VIEW_REPORTS'),
  );
  const canLockCustomers = Boolean(
    currentUser?.isSuperAdmin || hasPermission('MANAGE_COD'),
  );
  const isSuperAdmin = Boolean(currentUser?.isSuperAdmin);

  const [mainTab, setMainTab] = useState<GovernanceTab>(() =>
    canManageDrivers
      ? 'DRIVER'
      : canManageStaff
        ? 'OPERATIONS_STAFF'
        : canViewCustomers
          ? 'CUSTOMER'
          : 'DRIVER',
  );
  const [statusTab, setStatusTab] = useState<'ALL' | AccountStatus>('PENDING_APPROVAL');
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerTierFilter, setCustomerTierFilter] = useState<'ALL' | CustomerTier>('ALL');
  const [customerStatusFilter, setCustomerStatusFilter] = useState<'ALL' | AccountStatus>('ALL');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
    () => state.users.find((u) => u.role === 'CUSTOMER')?.id ?? '',
  );
  const [remoteCustomerOrders, setRemoteCustomerOrders] = useState<Record<string, number>>({});
  const [isSyncingGovernance, setIsSyncingGovernance] = useState(false);

  useEffect(() => {
    if (!getAuthToken()) return;
    let alive = true;
    setIsSyncingGovernance(true);
    void syncAdminGovernanceFromBackend()
      .then((counts) => {
        if (alive && Object.keys(counts).length > 0) {
          setRemoteCustomerOrders(counts);
        }
      })
      .finally(() => {
        if (alive) setIsSyncingGovernance(false);
      });
    return () => {
      alive = false;
    };
  }, [syncAdminGovernanceFromBackend]);
  const [selectedDriverId, setSelectedDriverId] = useState<string>(
    () =>
      state.driverProfiles.find((d) =>
        state.users.some((u) => u.id === d.userId && u.accountStatus === 'PENDING_APPROVAL'),
      )?.id ??
      state.driverProfiles[0]?.id ??
      '',
  );
  const [selectedStaffId, setSelectedStaffId] = useState<string>(
    () =>
      state.users.find(
        (u) => u.role === 'OPERATIONS_STAFF' && u.accountStatus === 'PENDING_APPROVAL',
      )?.id ?? '',
  );
  const [inspectNote, setInspectNote] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [lockModalTarget, setLockModalTarget] = useState<User | null>(null);
  const [internalModalOpen, setInternalModalOpen] = useState(false);
  const [subAdminModalOpen, setSubAdminModalOpen] = useState(false);
  const [editingSubAdmin, setEditingSubAdmin] = useState<User | null>(null);
  const [editSubPerms, setEditSubPerms] = useState<AdminPermission[]>([]);
  const [editSubRegion, setEditSubRegion] = useState<ManagedRegion>('ALL');
  const [editSubStatus, setEditSubStatus] = useState<'ACTIVE' | 'LOCKED'>('ACTIVE');

  const reasonForm = useForm<GovernanceReasonFormValues>({
    resolver: zodResolver(governanceReasonSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    defaultValues: { reason: '' },
  });

  const internalForm = useForm<CreateInternalAccountFormValues>({
    resolver: zodResolver(createInternalAccountSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    defaultValues: {
      role: canManageDrivers ? 'DRIVER' : 'OPERATIONS_STAFF',
      fullName: '',
      email: '',
      phone: '',
      password: '',
      homeProvinceId: 'prov-hn',
      assignedHubId: state.hubs[0]?.id ?? 'hub-hn-01',
      vehicleType: 'TRUCK_2T',
      plateNumber: '',
      licenseNumber: '',
    },
  });

  const subAdminForm = useForm<CreateSubAdminFormValues>({
    resolver: zodResolver(createSubAdminSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    defaultValues: {
      fullName: '',
      email: '',
      phone: '',
      password: '',
      permissions: ['MANAGE_DRIVERS'],
      managedRegion: 'NORTH',
      assignedHubId: state.hubs[0]?.id ?? 'hub-hn-01',
    },
  });

  const enrichedDrivers = useMemo(() => {
    return state.driverProfiles
      .map((drv) => {
        const usr = state.users.find((u) => u.id === drv.userId);
        const prov = state.provinces.find((p) => p.id === drv.homeProvinceId);
        return { drv, usr, prov };
      })
      .filter((item) => Boolean(item.usr));
  }, [state.driverProfiles, state.users, state.provinces]);

  const opsStaffList = useMemo(
    () => state.users.filter((u) => u.role === 'OPERATIONS_STAFF'),
    [state.users],
  );

  const subAdminList = useMemo(
    () => state.users.filter((u) => u.role === 'ADMIN' && !u.isSuperAdmin),
    [state.users],
  );

  const customerList = useMemo(() => {
    return state.users
      .filter((u) => u.role === 'CUSTOMER')
      .map((usr) => {
        const profile = state.customerProfiles.find((c) => c.userId === usr.id);
        const localOrders = state.orders.filter((o) => o.customerId === usr.id);
        const orderCount = Math.max(
          localOrders.length,
          remoteCustomerOrders[usr.id] ?? 0,
        );
        return { usr, profile, localOrders, orderCount };
      });
  }, [state.users, state.customerProfiles, state.orders, remoteCustomerOrders]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    return customerList.filter(({ usr, profile }) => {
      if (customerStatusFilter !== 'ALL' && usr.accountStatus !== customerStatusFilter) {
        return false;
      }
      if (customerTierFilter !== 'ALL' && (profile?.tier ?? 'INDIVIDUAL') !== customerTierFilter) {
        return false;
      }
      if (
        q &&
        !usr.fullName.toLowerCase().includes(q) &&
        !usr.email.toLowerCase().includes(q) &&
        !usr.phone.includes(q) &&
        !(profile?.companyName ?? '').toLowerCase().includes(q) &&
        !(profile?.taxCode ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [customerList, customerSearch, customerTierFilter, customerStatusFilter]);

  const selectedCustomerItem =
    customerList.find((c) => c.usr.id === selectedCustomerId) ??
    filteredCustomers[0] ??
    customerList[0];

  const filteredDrivers = useMemo(() => {
    if (statusTab === 'ALL') return enrichedDrivers;
    return enrichedDrivers.filter((d) => d.usr?.accountStatus === statusTab);
  }, [enrichedDrivers, statusTab]);

  const filteredStaff = useMemo(() => {
    if (statusTab === 'ALL') return opsStaffList;
    return opsStaffList.filter((u) => u.accountStatus === statusTab);
  }, [opsStaffList, statusTab]);

  const selectedDriverItem =
    enrichedDrivers.find((d) => d.drv.id === selectedDriverId) ??
    filteredDrivers[0] ??
    enrichedDrivers[0];

  const selectedStaffUser =
    opsStaffList.find((u) => u.id === selectedStaffId) ??
    filteredStaff[0] ??
    opsStaffList[0];

  const handleApproveUser = (usr: User) => {
    setErrorBanner(null);
    const res = approveUserAccount(usr.id, inspectNote);
    if (!res.ok) {
      setErrorBanner(res.error ?? 'Không thể phê duyệt.');
      return;
    }
    setNotice(
      `Đã duyệt tài khoản ${usr.fullName} (${usr.role}) → ACTIVE và ghi Audit Log.`,
    );
    setInspectNote('');
  };

  const handleOpenLockOrUnlock = (usr: User) => {
    if (usr.accountStatus === 'LOCKED') {
      const res = toggleUserLockAccount(usr.id, 'Admin mở khóa hoạt động lại');
      if (!res.ok) {
        setErrorBanner(res.error ?? 'Không thể mở khóa.');
        return;
      }
      setNotice(`Đã mở khóa tài khoản ${usr.fullName} → ACTIVE.`);
      return;
    }
    reasonForm.reset({ reason: '' });
    setLockModalTarget(usr);
  };

  const handleLockSubmit = (values: GovernanceReasonFormValues) => {
    if (!lockModalTarget) return;
    const res = toggleUserLockAccount(lockModalTarget.id, values.reason);
    if (!res.ok) {
      reasonForm.setError('reason', {
        type: 'server',
        message: res.error ?? 'Không thể khóa tài khoản.',
      });
      return;
    }
    setNotice(`Đã khóa tài khoản ${lockModalTarget.fullName}: "${values.reason}".`);
    setLockModalTarget(null);
  };

  const handleInternalSubmit = async (values: CreateInternalAccountFormValues) => {
    setErrorBanner(null);
    const res = await createInternalAccount({
      role: values.role,
      fullName: values.fullName,
      email: values.email,
      phone: values.phone,
      password: values.password,
      homeProvinceId: values.homeProvinceId,
      assignedHubId: values.assignedHubId,
      vehicleType: values.vehicleType,
      plateNumber: values.plateNumber,
      licenseNumber: values.licenseNumber,
    });
    if (!res.ok) {
      if (res.fieldErrors) {
        for (const [k, msg] of Object.entries(res.fieldErrors)) {
          internalForm.setError(k as keyof CreateInternalAccountFormValues, {
            type: 'server',
            message: msg,
          });
        }
      }
      setErrorBanner(res.error ?? 'Không thể cấp tài khoản nội bộ.');
      return;
    }
    setNotice(
      `Đã cấp tài khoản nội bộ ${values.role} cho ${values.fullName} (ACTIVE • bắt buộc đổi mật khẩu lần đầu).`,
    );
    internalForm.reset();
    setInternalModalOpen(false);
  };

  const handleSubAdminSubmit = async (values: CreateSubAdminFormValues) => {
    setErrorBanner(null);
    const res = await createSubAdmin({
      fullName: values.fullName,
      email: values.email,
      phone: values.phone,
      password: values.password,
      permissions: values.permissions as AdminPermission[],
      managedRegion: values.managedRegion,
      assignedHubId: values.assignedHubId,
    });
    if (!res.ok) {
      if (res.fieldErrors) {
        for (const [k, msg] of Object.entries(res.fieldErrors)) {
          subAdminForm.setError(k as keyof CreateSubAdminFormValues, {
            type: 'server',
            message: msg,
          });
        }
      }
      setErrorBanner(res.error ?? 'Không thể tạo Admin phụ.');
      return;
    }
    setNotice(`Đã tạo Admin phụ ${values.fullName} (Miền ${values.managedRegion}).`);
    subAdminForm.reset();
    setSubAdminModalOpen(false);
  };

  const handleSaveEditSubAdmin = async () => {
    if (!editingSubAdmin || editSubPerms.length === 0) {
      setErrorBanner('Vui lòng giữ ít nhất 1 quyền cho Admin phụ.');
      return;
    }
    const res = await updateSubAdmin(editingSubAdmin.id, {
      permissions: editSubPerms,
      managedRegion: editSubRegion,
      assignedHubId: editingSubAdmin.assignedHubId,
      accountStatus: editSubStatus,
    });
    if (!res.ok) {
      setErrorBanner(res.error ?? 'Không thể cập nhật Admin phụ.');
      return;
    }
    setNotice(`Đã cập nhật phân quyền Admin phụ ${editingSubAdmin.fullName}.`);
    setEditingSubAdmin(null);
  };

  const internalRole = internalForm.watch('role');
  const selectedSubPerms = subAdminForm.watch('permissions');

  const effectiveTab: GovernanceTab =
    mainTab === 'DRIVER' && canManageDrivers
      ? 'DRIVER'
      : mainTab === 'OPERATIONS_STAFF' && canManageStaff
        ? 'OPERATIONS_STAFF'
        : mainTab === 'CUSTOMER' && canViewCustomers
          ? 'CUSTOMER'
          : mainTab === 'SUB_ADMIN' && isSuperAdmin
            ? 'SUB_ADMIN'
            : canManageDrivers
              ? 'DRIVER'
              : canManageStaff
                ? 'OPERATIONS_STAFF'
                : canViewCustomers
                  ? 'CUSTOMER'
                  : 'DRIVER';

  return (
    <AdminLayout>
      <div className="space-y-5 p-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white px-6 py-4 shadow-xs">
          <div>
            <h1 className="text-xl font-extrabold text-[#0F172A]">
              Quản trị Nhân sự, Đội xe 5 loại &amp; Phân quyền Admin phụ
            </h1>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Phê duyệt Tài xế / Nhân viên Kho (PENDING_APPROVAL → ACTIVE), cấp tài khoản nội bộ &amp; quản trị RBAC Sub-Admin.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {(canManageDrivers || canManageStaff) && (
              <button
                type="button"
                onClick={() => {
                  internalForm.reset({
                    role: canManageDrivers ? 'DRIVER' : 'OPERATIONS_STAFF',
                    fullName: '',
                    email: '',
                    phone: '',
                    password: '',
                    homeProvinceId: 'prov-hn',
                    assignedHubId: state.hubs[0]?.id ?? 'hub-hn-01',
                    vehicleType: 'TRUCK_2T',
                    plateNumber: '',
                    licenseNumber: '',
                  });
                  setInternalModalOpen(true);
                }}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#F97316] px-4 text-xs font-bold text-white shadow-xs hover:bg-[#EA580C]"
              >
                <UserPlus className="h-4 w-4" />
                + Cấp tài khoản nội bộ
              </button>
            )}
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => setSubAdminModalOpen(true)}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0F4C81] px-4 text-xs font-bold text-white shadow-xs hover:bg-[#0B3A63]"
              >
                <ShieldPlus className="h-4 w-4" />
                + Tạo Admin phụ
              </button>
            )}
          </div>
        </header>

        {/* 3 Primary Governance Tabs */}
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E2E8F0] bg-white p-2 shadow-xs">
          {canManageDrivers && (
            <button
              type="button"
              onClick={() => setMainTab('DRIVER')}
              className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                effectiveTab === 'DRIVER'
                  ? 'bg-[#0F4C81] text-white shadow-xs'
                  : 'text-[#475569] hover:bg-slate-50'
              }`}
            >
              <Truck className="h-4 w-4" />
              Tài xế &amp; Đội xe 5 loại (DRIVER) ({enrichedDrivers.length})
            </button>
          )}
          {canManageStaff && (
            <button
              type="button"
              onClick={() => setMainTab('OPERATIONS_STAFF')}
              className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                effectiveTab === 'OPERATIONS_STAFF'
                  ? 'bg-[#0F4C81] text-white shadow-xs'
                  : 'text-[#475569] hover:bg-slate-50'
              }`}
            >
              <Warehouse className="h-4 w-4" />
              Nhân viên Kho (OPERATIONS_STAFF) ({opsStaffList.length})
            </button>
          )}
          {canViewCustomers && (
            <button
              type="button"
              onClick={() => setMainTab('CUSTOMER')}
              className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                effectiveTab === 'CUSTOMER'
                  ? 'bg-[#0F4C81] text-white shadow-xs'
                  : 'text-[#475569] hover:bg-slate-50'
              }`}
            >
              <Store className="h-4 w-4" />
              Khách hàng (CUSTOMER) ({customerList.length})
            </button>
          )}
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => setMainTab('SUB_ADMIN')}
              className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                effectiveTab === 'SUB_ADMIN'
                  ? 'bg-[#0F4C81] text-white shadow-xs'
                  : 'text-[#475569] hover:bg-slate-50'
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              Admin phụ (Sub-Admin) ({subAdminList.length})
            </button>
          )}
        </div>

        {isSyncingGovernance && (
          <PageLoadingScreen
            variant="inline"
            label="Đang đồng bộ danh sách nhân sự & thống kê đơn từ máy chủ..."
          />
        )}

        {notice && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {errorBanner && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-[#DC2626]"
          >
            {errorBanner}
          </div>
        )}

        {/* TAB 1: DRIVER & FLEET */}
        {effectiveTab === 'DRIVER' && canManageDrivers && (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              {VEHICLE_TYPES.map((vt) => {
                const count = enrichedDrivers.filter(
                  (d) => d.drv.vehicleType === vt,
                ).length;
                return (
                  <KpiCard
                    key={vt}
                    title={VEHICLE_LABELS[vt]}
                    value={`${count} xe`}
                    subtitle="Đội xe đường bộ"
                    accent={vt === 'MOTORBIKE' ? 'orange' : 'navy'}
                    icon={<Truck className="h-4 w-4 text-[#0F4C81]" />}
                  />
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs lg:col-span-7">
                <div className="flex flex-wrap items-center gap-2 border-b border-[#E2E8F0] pb-3">
                  {(
                    [
                      [
                        'PENDING_APPROVAL',
                        `Chờ duyệt (${enrichedDrivers.filter((d) => d.usr?.accountStatus === 'PENDING_APPROVAL').length})`,
                      ],
                      [
                        'ACTIVE',
                        `Đang hoạt động (${enrichedDrivers.filter((d) => d.usr?.accountStatus === 'ACTIVE').length})`,
                      ],
                      [
                        'LOCKED',
                        `Đã khóa (${enrichedDrivers.filter((d) => d.usr?.accountStatus === 'LOCKED').length})`,
                      ],
                      ['ALL', `Tất cả (${enrichedDrivers.length})`],
                    ] as const
                  ).map(([k, label]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setStatusTab(k)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
                        statusTab === k
                          ? 'bg-[#0B3A63] text-white'
                          : 'bg-slate-100 text-[#475569]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E2E8F0] text-[#64748B]">
                      <tr>
                        <th className="py-2 pr-2">Họ tên &amp; SĐT</th>
                        <th className="px-2 py-2">Loại xe / Biển số</th>
                        <th className="px-2 py-2">Trọng tải</th>
                        <th className="px-2 py-2">Trạm gốc</th>
                        <th className="pl-2 py-2">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9]">
                      {filteredDrivers.map(({ drv, usr, prov }) => {
                        const selected = selectedDriverItem?.drv.id === drv.id;
                        return (
                          <tr
                            key={drv.id}
                            onClick={() => setSelectedDriverId(drv.id)}
                            className={`cursor-pointer ${
                              selected ? 'bg-[#EFF6FF]' : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="py-3 pr-2">
                              <div className="font-bold text-[#0F172A]">
                                {usr!.fullName}
                              </div>
                              <div className="text-[11px] text-[#64748B]">
                                {usr!.phone} • {usr!.email}
                              </div>
                            </td>
                            <td className="px-2 py-3">
                              <div className="font-semibold text-[#0F4C81]">
                                {VEHICLE_LABELS[drv.vehicleType]}
                              </div>
                              <div className="font-mono text-[11px] text-[#334155]">
                                {drv.plateNumber}
                              </div>
                            </td>
                            <td className="px-2 py-3 tabular-nums">
                              {drv.maxWeightKg.toLocaleString('vi-VN')} kg •{' '}
                              {drv.maxVolumeCbm} m³
                            </td>
                            <td className="px-2 py-3">{prov?.name}</td>
                            <td className="pl-2 py-3">
                              <ToneBadge
                                tone={
                                  usr!.accountStatus === 'ACTIVE'
                                    ? 'green'
                                    : usr!.accountStatus === 'PENDING_APPROVAL'
                                      ? 'orange'
                                      : 'red'
                                }
                              >
                                {usr!.accountStatus}
                              </ToneBadge>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>

              <aside className="rounded-2xl border border-[#CBD5E1] bg-white p-6 shadow-xs lg:col-span-5">
                {selectedDriverItem && selectedDriverItem.usr ? (
                  <div className="space-y-4">
                    <div className="flex items-start justify-between border-b border-[#E2E8F0] pb-3">
                      <div>
                        <h2 className="text-base font-extrabold text-[#0F172A]">
                          {selectedDriverItem.usr.fullName}
                        </h2>
                        <p className="text-xs text-[#64748B]">
                          {selectedDriverItem.usr.email} •{' '}
                          {selectedDriverItem.usr.phone}
                        </p>
                      </div>
                      <ToneBadge
                        tone={
                          selectedDriverItem.usr.accountStatus === 'ACTIVE'
                            ? 'green'
                            : selectedDriverItem.usr.accountStatus ===
                                'PENDING_APPROVAL'
                              ? 'orange'
                              : 'red'
                        }
                      >
                        {selectedDriverItem.usr.accountStatus}
                      </ToneBadge>
                    </div>

                    <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F8FAFC] p-4 text-xs">
                      <div>
                        <div className="text-[#64748B]">Loại phương tiện</div>
                        <div className="font-bold text-[#0F4C81]">
                          {VEHICLE_LABELS[selectedDriverItem.drv.vehicleType]}
                        </div>
                      </div>
                      <div>
                        <div className="text-[#64748B]">Biển số &amp; GPLX</div>
                        <div className="font-mono font-bold text-[#0F172A]">
                          {selectedDriverItem.drv.plateNumber} •{' '}
                          {maskLicenseNumber(selectedDriverItem.drv.licenseNumber)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[#64748B]">Giấy phép lái xe</div>
                        <div className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                          <FileCheck2 className="h-3.5 w-3.5" />
                          {selectedDriverItem.drv.gplxDocName}
                        </div>
                      </div>
                      <div>
                        <div className="text-[#64748B]">Đăng kiểm / Cavet</div>
                        <div className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                          <FileCheck2 className="h-3.5 w-3.5" />
                          {selectedDriverItem.drv.vehicleDocName}
                        </div>
                      </div>
                    </div>

                    {selectedDriverItem.usr.rejectionReason && (
                      <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#DC2626]">
                        <strong>Lý do khóa:</strong>{' '}
                        {selectedDriverItem.usr.rejectionReason}
                      </div>
                    )}

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#475569]">
                        Ghi chú thẩm định của Admin (ghi vào Audit Log)
                      </label>
                      <input
                        type="text"
                        value={inspectNote}
                        onChange={(e) => setInspectNote(e.target.value)}
                        placeholder="VD: Đã đối chiếu GPLX hạng C & đăng kiểm hợp lệ..."
                        className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-xs"
                      />
                    </div>

                    <div className="flex flex-col gap-2.5 pt-1">
                      {selectedDriverItem.usr.accountStatus ===
                        'PENDING_APPROVAL' && (
                        <button
                          type="button"
                          onClick={() => handleApproveUser(selectedDriverItem.usr!)}
                          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-xs font-bold text-white shadow-xs hover:bg-emerald-700"
                        >
                          <ShieldCheck className="h-4 w-4" />
                          Duyệt hồ sơ (Approve)
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleOpenLockOrUnlock(selectedDriverItem.usr!)}
                        className={`inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border text-xs font-bold ${
                          selectedDriverItem.usr.accountStatus === 'LOCKED'
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                            : 'border-red-300 bg-white text-[#DC2626] hover:bg-red-50'
                        }`}
                      >
                        {selectedDriverItem.usr.accountStatus === 'LOCKED' ? (
                          <>
                            <Unlock className="h-4 w-4" />
                            Mở khóa tài khoản
                          </>
                        ) : (
                          <>
                            <Lock className="h-4 w-4" />
                            Khóa / Từ chối tài khoản
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ) : null}
              </aside>
            </div>
          </>
        )}

        {/* TAB 2: OPERATIONS_STAFF */}
        {effectiveTab === 'OPERATIONS_STAFF' && canManageStaff && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2 border-b border-[#E2E8F0] pb-3">
                {(
                  [
                    [
                      'PENDING_APPROVAL',
                      `Chờ duyệt (${opsStaffList.filter((u) => u.accountStatus === 'PENDING_APPROVAL').length})`,
                    ],
                    [
                      'ACTIVE',
                      `Hoạt động (${opsStaffList.filter((u) => u.accountStatus === 'ACTIVE').length})`,
                    ],
                    [
                      'LOCKED',
                      `Đã khóa (${opsStaffList.filter((u) => u.accountStatus === 'LOCKED').length})`,
                    ],
                    ['ALL', `Tất cả (${opsStaffList.length})`],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setStatusTab(k)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
                      statusTab === k
                        ? 'bg-[#0B3A63] text-white'
                        : 'bg-slate-100 text-[#475569]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E2E8F0] text-[#64748B]">
                    <tr>
                      <th className="py-2 pr-2">Họ tên &amp; Email</th>
                      <th className="px-2 py-2">Số điện thoại</th>
                      <th className="px-2 py-2">Kho trực thuộc</th>
                      <th className="pl-2 py-2">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {filteredStaff.map((staff) => {
                      const hub = state.hubs.find((h) => h.id === staff.assignedHubId);
                      return (
                        <tr
                          key={staff.id}
                          onClick={() => setSelectedStaffId(staff.id)}
                          className={`cursor-pointer ${
                            selectedStaffUser?.id === staff.id
                              ? 'bg-[#EFF6FF]'
                              : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-3 pr-2">
                            <div className="font-bold text-[#0F172A]">
                              {staff.fullName}
                            </div>
                            <div className="text-[11px] text-[#64748B]">{staff.email}</div>
                          </td>
                          <td className="px-2 py-3 font-mono">{staff.phone}</td>
                          <td className="px-2 py-3">
                            {hub ? `${hub.hubCode} • ${hub.provinceName}` : 'Chưa gán kho'}
                          </td>
                          <td className="pl-2 py-3">
                            <ToneBadge
                              tone={
                                staff.accountStatus === 'ACTIVE'
                                  ? 'green'
                                  : staff.accountStatus === 'PENDING_APPROVAL'
                                    ? 'orange'
                                    : 'red'
                              }
                            >
                              {staff.accountStatus}
                            </ToneBadge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            <aside className="rounded-2xl border border-[#CBD5E1] bg-white p-6 shadow-xs lg:col-span-5">
              {selectedStaffUser ? (
                <div className="space-y-4">
                  <div className="flex items-start justify-between border-b border-[#E2E8F0] pb-3">
                    <div>
                      <h2 className="text-base font-extrabold text-[#0F172A]">
                        {selectedStaffUser.fullName}
                      </h2>
                      <p className="text-xs text-[#64748B]">
                        {selectedStaffUser.email} • {selectedStaffUser.phone}
                      </p>
                    </div>
                    <ToneBadge
                      tone={
                        selectedStaffUser.accountStatus === 'ACTIVE'
                          ? 'green'
                          : selectedStaffUser.accountStatus === 'PENDING_APPROVAL'
                            ? 'orange'
                            : 'red'
                      }
                    >
                      {selectedStaffUser.accountStatus}
                    </ToneBadge>
                  </div>

                  {selectedStaffUser.rejectionReason && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#DC2626]">
                      <strong>Lý do khóa:</strong> {selectedStaffUser.rejectionReason}
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#475569]">
                      Ghi chú phê duyệt nhân viên kho
                    </label>
                    <input
                      type="text"
                      value={inspectNote}
                      onChange={(e) => setInspectNote(e.target.value)}
                      placeholder="VD: Xác nhận nhân sự chính thức tại kho..."
                      className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-xs"
                    />
                  </div>

                  <div className="flex flex-col gap-2.5">
                    {selectedStaffUser.accountStatus === 'PENDING_APPROVAL' && (
                      <button
                        type="button"
                        onClick={() => handleApproveUser(selectedStaffUser)}
                        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-xs font-bold text-white shadow-xs hover:bg-emerald-700"
                      >
                        <ShieldCheck className="h-4 w-4" />
                        Duyệt Nhân viên Kho (Approve)
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleOpenLockOrUnlock(selectedStaffUser)}
                      className={`inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border text-xs font-bold ${
                        selectedStaffUser.accountStatus === 'LOCKED'
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                          : 'border-red-300 bg-white text-[#DC2626] hover:bg-red-50'
                      }`}
                    >
                      {selectedStaffUser.accountStatus === 'LOCKED' ? 'Mở khóa tài khoản' : 'Khóa / Từ chối tài khoản'}
                    </button>
                  </div>
                </div>
              ) : null}
            </aside>
          </div>
        )}

        {/* TAB 3: CUSTOMERS */}
        {effectiveTab === 'CUSTOMER' && canViewCustomers && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[#64748B]" />
                  <input
                    type="text"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="Tìm tên khách hàng, email, SĐT, công ty, MST..."
                    className="h-9 w-full rounded-lg border border-[#CBD5E1] pr-3 pl-9 text-xs"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['ALL', 'INDIVIDUAL', 'SHOP', 'ENTERPRISE'] as const).map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => setCustomerTierFilter(tier)}
                      className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                        customerTierFilter === tier
                          ? 'bg-[#0B3A63] text-white'
                          : 'bg-slate-100 text-[#475569]'
                      }`}
                    >
                      {tier === 'ALL' ? 'Tất cả hạng' : tier}
                    </button>
                  ))}
                  {(['ALL', 'ACTIVE', 'LOCKED'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setCustomerStatusFilter(st)}
                      className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                        customerStatusFilter === st
                          ? 'bg-[#F97316] text-white'
                          : 'bg-slate-100 text-[#475569]'
                      }`}
                    >
                      {st === 'ALL' ? 'Mọi trạng thái' : st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E2E8F0] text-[#64748B]">
                    <tr>
                      <th className="py-2 pr-2">Khách hàng / Doanh nghiệp</th>
                      <th className="px-2 py-2">Phân hạng</th>
                      <th className="px-2 py-2">Công nợ / Hạn mức</th>
                      <th className="px-2 py-2">Đơn hàng</th>
                      <th className="pl-2 py-2">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {filteredCustomers.map(({ usr, profile, orderCount }) => {
                      const selected = selectedCustomerItem?.usr.id === usr.id;
                      const tier = profile?.tier ?? 'INDIVIDUAL';
                      return (
                        <tr
                          key={usr.id}
                          onClick={() => setSelectedCustomerId(usr.id)}
                          className={`cursor-pointer ${
                            selected ? 'bg-[#EFF6FF]' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-3 pr-2">
                            <div className="font-bold text-[#0F172A]">{usr.fullName}</div>
                            <div className="text-[11px] text-[#64748B]">
                              {usr.email} • {usr.phone}
                            </div>
                          </td>
                          <td className="px-2 py-3">
                            <ToneBadge
                              tone={
                                tier === 'ENTERPRISE'
                                  ? 'navy'
                                  : tier === 'SHOP'
                                    ? 'orange'
                                    : 'slate'
                              }
                            >
                              {tier} (-{profile?.discountRate ?? 0}%)
                            </ToneBadge>
                          </td>
                          <td className="px-2 py-3 tabular-nums">
                            {tier === 'ENTERPRISE' ? (
                              <div>
                                <div className="font-semibold text-[#0F172A]">
                                  {formatVnd(profile?.currentDebt ?? 0)}
                                </div>
                                <div className="text-[10px] text-[#64748B]">
                                  / {formatVnd(profile?.creditLimit ?? 0)}
                                </div>
                              </div>
                            ) : (
                              <span className="text-[#64748B]">Thanh toán theo đơn</span>
                            )}
                          </td>
                          <td className="px-2 py-3 font-mono font-bold text-[#0F4C81]">
                            {orderCount} đơn
                          </td>
                          <td className="pl-2 py-3">
                            <ToneBadge tone={usr.accountStatus === 'ACTIVE' ? 'green' : 'red'}>
                              {usr.accountStatus}
                            </ToneBadge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            <aside className="rounded-2xl border border-[#CBD5E1] bg-white p-6 shadow-xs lg:col-span-5">
              {selectedCustomerItem ? (
                <div className="space-y-4">
                  <div className="flex items-start justify-between border-b border-[#E2E8F0] pb-3">
                    <div>
                      <h2 className="text-base font-extrabold text-[#0F172A]">
                        {selectedCustomerItem.usr.fullName}
                      </h2>
                      <p className="text-xs text-[#64748B]">
                        {selectedCustomerItem.usr.email} • {selectedCustomerItem.usr.phone}
                      </p>
                    </div>
                    <ToneBadge
                      tone={selectedCustomerItem.usr.accountStatus === 'ACTIVE' ? 'green' : 'red'}
                    >
                      {selectedCustomerItem.usr.accountStatus}
                    </ToneBadge>
                  </div>

                  <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F8FAFC] p-4 text-xs">
                    <div>
                      <div className="text-[#64748B]">Phân hạng &amp; Chiết khấu</div>
                      <div className="font-bold text-[#0F4C81]">
                        {selectedCustomerItem.profile?.tier ?? 'INDIVIDUAL'} (
                        {selectedCustomerItem.profile?.discountRate ?? 0}%)
                      </div>
                    </div>
                    <div>
                      <div className="text-[#64748B]">Mã số thuế / Công ty</div>
                      <div className="font-semibold text-[#0F172A]">
                        {selectedCustomerItem.profile?.taxCode
                          ? maskTaxCode(selectedCustomerItem.profile.taxCode)
                          : 'Cá nhân / Hộ KD'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#64748B]">Ngân hàng đối soát COD</div>
                      <div className="font-semibold text-[#0F172A]">
                        {selectedCustomerItem.profile?.bankName || 'Vietcombank'} •{' '}
                        {selectedCustomerItem.profile?.bankAccountNumber
                          ? maskBankAccount(selectedCustomerItem.profile.bankAccountNumber)
                          : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#64748B]">Tổng số vận đơn</div>
                      <div className="font-bold text-[#0F4C81]">
                        {selectedCustomerItem.orderCount} vận đơn
                      </div>
                    </div>
                  </div>

                  {selectedCustomerItem.localOrders.length > 0 && (
                    <div>
                      <div className="mb-1.5 text-xs font-bold text-[#0F172A]">
                        Vận đơn gần nhất ({selectedCustomerItem.localOrders.length})
                      </div>
                      <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1 text-xs">
                        {selectedCustomerItem.localOrders.slice(0, 5).map((ord) => (
                          <div
                            key={ord.id}
                            className="flex items-center justify-between rounded-lg border border-[#E2E8F0] px-3 py-2"
                          >
                            <div>
                              <span className="font-mono font-bold text-[#0F4C81]">
                                {ord.waybillCode}
                              </span>
                              <span className="ml-2 text-[11px] text-[#64748B]">
                                COD {formatVnd(ord.codAmount)}
                              </span>
                            </div>
                            <ToneBadge tone="slate">{ord.status}</ToneBadge>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {selectedCustomerItem.usr.rejectionReason && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#DC2626]">
                      <strong>Lý do khóa:</strong> {selectedCustomerItem.usr.rejectionReason}
                    </div>
                  )}

                  {canLockCustomers && (
                    <button
                      type="button"
                      onClick={() => handleOpenLockOrUnlock(selectedCustomerItem.usr)}
                      className={`inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border text-xs font-bold ${
                        selectedCustomerItem.usr.accountStatus === 'LOCKED'
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                          : 'border-red-300 bg-white text-[#DC2626] hover:bg-red-50'
                      }`}
                    >
                      {selectedCustomerItem.usr.accountStatus === 'LOCKED' ? (
                        <>
                          <Unlock className="h-4 w-4" />
                          Mở khóa tài khoản Khách hàng
                        </>
                      ) : (
                        <>
                          <Lock className="h-4 w-4" />
                          Khóa tài khoản Khách hàng
                        </>
                      )}
                    </button>
                  )}
                </div>
              ) : null}
            </aside>
          </div>
        )}

        {/* TAB 4: SUB_ADMIN (SUPER ADMIN ONLY) */}
        {effectiveTab === 'SUB_ADMIN' && isSuperAdmin && (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold text-[#0F172A]">
                  Danh sách Admin phụ (Sub-Admin) &amp; Phạm vi Quyền hạn
                </h2>
                <p className="text-xs text-[#64748B]">
                  Chỉ Admin tổng ({currentUser?.email}) được tạo, sửa quyền, phân miền hoặc khóa Admin phụ.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubAdminModalOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F4C81] px-3.5 text-xs font-bold text-white hover:bg-[#0B3A63]"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm Admin phụ
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E8F0] text-[#64748B]">
                  <tr>
                    <th className="py-2 pr-3">Họ tên &amp; Email</th>
                    <th className="px-3 py-2">Miền quản lý</th>
                    <th className="px-3 py-2">Danh sách quyền (Permissions)</th>
                    <th className="px-3 py-2">Trạng thái</th>
                    <th className="pl-3 py-2 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {subAdminList.map((sub) => (
                    <tr key={sub.id} className="hover:bg-slate-50">
                      <td className="py-3 pr-3">
                        <div className="font-bold text-[#0F172A]">{sub.fullName}</div>
                        <div className="text-[11px] text-[#64748B]">
                          {sub.email} • {sub.phone}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-semibold text-[#0F4C81]">
                        {sub.managedRegion ?? 'ALL'}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap gap-1">
                          {(sub.permissions ?? []).map((p) => (
                            <span
                              key={p}
                              className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#334155]"
                            >
                              {p}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <ToneBadge tone={sub.accountStatus === 'ACTIVE' ? 'green' : 'red'}>
                          {sub.accountStatus}
                        </ToneBadge>
                      </td>
                      <td className="pl-3 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSubAdmin(sub);
                            setEditSubPerms(sub.permissions ?? []);
                            setEditSubRegion(sub.managedRegion ?? 'ALL');
                            setEditSubStatus(
                              sub.accountStatus === 'LOCKED' ? 'LOCKED' : 'ACTIVE',
                            );
                          }}
                          className="rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-xs font-semibold text-[#0F4C81] hover:bg-[#EFF6FF]"
                        >
                          Sửa quyền / Khóa
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* LOCK REASON MODAL */}
      {lockModalTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#0F172A]">
                Xác nhận Khóa / Từ chối Tài khoản
              </h3>
              <button type="button" onClick={() => setLockModalTarget(null)}>
                <X className="h-5 w-5 text-[#64748B]" />
              </button>
            </div>
            <p className="mt-1 text-xs text-[#475569]">
              Tài khoản: <strong>{lockModalTarget.fullName}</strong> ({lockModalTarget.email})
            </p>
            <form
              noValidate
              onSubmit={reasonForm.handleSubmit(handleLockSubmit)}
              className="mt-4 space-y-3"
            >
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
                  Lý do khóa / từ chối (Bắt buộc)
                  <RequiredMark />
                </label>
                <textarea
                  rows={3}
                  placeholder="Nhập rõ lý do sai hồ sơ, hết hạn GPLX hoặc vi phạm..."
                  {...reasonForm.register('reason')}
                  className={`w-full rounded-lg border p-3 text-xs focus:outline-hidden ${errorInputClass(Boolean(reasonForm.formState.errors.reason))}`}
                />
                <FieldError message={reasonForm.formState.errors.reason?.message} />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setLockModalTarget(null)}
                  className="rounded-lg border border-[#CBD5E1] px-4 py-2 text-xs font-semibold"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#DC2626] px-4 py-2 text-xs font-bold text-white"
                >
                  Xác nhận khóa &amp; Ghi Audit Log
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE INTERNAL ACCOUNT MODAL */}
      {internalModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-extrabold text-[#0F172A]">
                Cấp tài khoản nội bộ trực tiếp (ACTIVE)
              </h3>
              <button type="button" onClick={() => setInternalModalOpen(false)}>
                <X className="h-5 w-5 text-[#64748B]" />
              </button>
            </div>
            <form
              noValidate
              onSubmit={internalForm.handleSubmit(handleInternalSubmit)}
              className="mt-4 space-y-3"
            >
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#475569]">
                  Vai trò cấp phát
                  <RequiredMark />
                </label>
                <select
                  {...internalForm.register('role')}
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold"
                >
                  {canManageDrivers && (
                    <option value="DRIVER">Tài xế Đường bộ (DRIVER)</option>
                  )}
                  {canManageStaff && (
                    <option value="OPERATIONS_STAFF">Nhân viên Kho (OPERATIONS_STAFF)</option>
                  )}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#475569]">
                    Họ và tên
                    <RequiredMark />
                  </label>
                  <input
                    {...internalForm.register('fullName')}
                    className={`h-10 w-full rounded-lg border px-3 text-xs focus:outline-hidden ${errorInputClass(Boolean(internalForm.formState.errors.fullName))}`}
                  />
                  <FieldError message={internalForm.formState.errors.fullName?.message} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#475569]">
                    Số điện thoại
                    <RequiredMark />
                  </label>
                  <input
                    {...internalForm.register('phone')}
                    className={`h-10 w-full rounded-lg border px-3 text-xs focus:outline-hidden ${errorInputClass(Boolean(internalForm.formState.errors.phone))}`}
                  />
                  <FieldError message={internalForm.formState.errors.phone?.message} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#475569]">
                    Email
                    <RequiredMark />
                  </label>
                  <input
                    {...internalForm.register('email')}
                    className={`h-10 w-full rounded-lg border px-3 text-xs focus:outline-hidden ${errorInputClass(Boolean(internalForm.formState.errors.email))}`}
                  />
                  <FieldError message={internalForm.formState.errors.email?.message} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#475569]">
                    Mật khẩu khởi tạo (bắt buộc đổi lần đầu)
                    <RequiredMark />
                  </label>
                  <input
                    type="password"
                    {...internalForm.register('password')}
                    className={`h-10 w-full rounded-lg border px-3 text-xs focus:outline-hidden ${errorInputClass(Boolean(internalForm.formState.errors.password))}`}
                  />
                  <FieldError message={internalForm.formState.errors.password?.message} />
                </div>
              </div>

              {internalRole === 'DRIVER' ? (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#475569]">
                      Loại xe
                      <RequiredMark />
                    </label>
                    <select
                      {...internalForm.register('vehicleType')}
                      className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs"
                    >
                      {VEHICLE_TYPES.map((vt) => (
                        <option key={vt} value={vt}>
                          {VEHICLE_LABELS[vt]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#475569]">
                      Tỉnh/TP trực thuộc
                      <RequiredMark />
                    </label>
                    <select
                      {...internalForm.register('homeProvinceId')}
                      className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs"
                    >
                      {state.provinces.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#475569]">
                      Biển số xe
                      <RequiredMark />
                    </label>
                    <input
                      placeholder="29H-901.22"
                      {...internalForm.register('plateNumber')}
                      className={`h-10 w-full rounded-lg border px-3 text-xs focus:outline-hidden ${errorInputClass(Boolean(internalForm.formState.errors.plateNumber))}`}
                    />
                    <FieldError message={internalForm.formState.errors.plateNumber?.message} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#475569]">
                      Số GPLX
                      <RequiredMark />
                    </label>
                    <input
                      placeholder="010198007788"
                      {...internalForm.register('licenseNumber')}
                      className={`h-10 w-full rounded-lg border px-3 text-xs focus:outline-hidden ${errorInputClass(Boolean(internalForm.formState.errors.licenseNumber))}`}
                    />
                    <FieldError message={internalForm.formState.errors.licenseNumber?.message} />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#475569]">
                    Kho / Bưu cục trực thuộc
                    <RequiredMark />
                  </label>
                  <select
                    {...internalForm.register('assignedHubId')}
                    className={`h-10 w-full rounded-lg border bg-white px-3 text-xs focus:outline-hidden ${errorInputClass(Boolean(internalForm.formState.errors.assignedHubId))}`}
                  >
                    {state.hubs.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.hubCode} — {h.name}
                      </option>
                    ))}
                  </select>
                  <FieldError message={internalForm.formState.errors.assignedHubId?.message} />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setInternalModalOpen(false)}
                  className="rounded-lg border border-[#CBD5E1] px-4 py-2 text-xs font-semibold"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#F97316] px-4 py-2 text-xs font-bold text-white"
                >
                  Cấp tài khoản ngay (ACTIVE)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE SUB-ADMIN MODAL (SUPER ADMIN ONLY) */}
      {subAdminModalOpen && isSuperAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-extrabold text-[#0F172A]">
                Tạo tài khoản Admin phụ (Sub-Admin)
              </h3>
              <button type="button" onClick={() => setSubAdminModalOpen(false)}>
                <X className="h-5 w-5 text-[#64748B]" />
              </button>
            </div>
            <form
              noValidate
              onSubmit={subAdminForm.handleSubmit(handleSubAdminSubmit)}
              className="mt-4 space-y-3"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#475569]">
                    Họ và tên
                    <RequiredMark />
                  </label>
                  <input
                    {...subAdminForm.register('fullName')}
                    className={`h-10 w-full rounded-lg border px-3 text-xs focus:outline-hidden ${errorInputClass(Boolean(subAdminForm.formState.errors.fullName))}`}
                  />
                  <FieldError message={subAdminForm.formState.errors.fullName?.message} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#475569]">
                    Số điện thoại
                    <RequiredMark />
                  </label>
                  <input
                    {...subAdminForm.register('phone')}
                    className={`h-10 w-full rounded-lg border px-3 text-xs focus:outline-hidden ${errorInputClass(Boolean(subAdminForm.formState.errors.phone))}`}
                  />
                  <FieldError message={subAdminForm.formState.errors.phone?.message} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#475569]">
                    Email
                    <RequiredMark />
                  </label>
                  <input
                    {...subAdminForm.register('email')}
                    className={`h-10 w-full rounded-lg border px-3 text-xs focus:outline-hidden ${errorInputClass(Boolean(subAdminForm.formState.errors.email))}`}
                  />
                  <FieldError message={subAdminForm.formState.errors.email?.message} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#475569]">
                    Mật khẩu tạm
                    <RequiredMark />
                  </label>
                  <input
                    type="password"
                    {...subAdminForm.register('password')}
                    className={`h-10 w-full rounded-lg border px-3 text-xs focus:outline-hidden ${errorInputClass(Boolean(subAdminForm.formState.errors.password))}`}
                  />
                  <FieldError message={subAdminForm.formState.errors.password?.message} />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#475569]">
                  Phạm vi Miền quản lý
                  <RequiredMark />
                </label>
                <select
                  {...subAdminForm.register('managedRegion')}
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs"
                >
                  {REGION_OPTIONS.map((r) => (
                    <option key={r.key} value={r.key}>
                      {r.label} ({r.key})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#475569]">
                  Cấp quyền chức năng (Permissions)
                  <RequiredMark />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {ADMIN_PERMISSION_OPTIONS.map((opt) => {
                    const checked = selectedSubPerms.includes(opt.key);
                    return (
                      <label
                        key={opt.key}
                        className="flex items-center gap-2 rounded-lg border border-slate-200 p-2 text-xs"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...selectedSubPerms, opt.key]
                              : selectedSubPerms.filter((k) => k !== opt.key);
                            subAdminForm.setValue('permissions', next, {
                              shouldValidate: true,
                            });
                          }}
                        />
                        <span>{opt.label}</span>
                      </label>
                    );
                  })}
                </div>
                <FieldError message={subAdminForm.formState.errors.permissions?.message} />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSubAdminModalOpen(false)}
                  className="rounded-lg border border-[#CBD5E1] px-4 py-2 text-xs font-semibold"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#0F4C81] px-4 py-2 text-xs font-bold text-white"
                >
                  Tạo Admin phụ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT SUB-ADMIN MODAL */}
      {editingSubAdmin && isSuperAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-base font-extrabold text-[#0F172A]">
              Chỉnh sửa Quyền Admin phụ
            </h3>
            <p className="text-xs text-[#64748B]">{editingSubAdmin.fullName}</p>
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#475569]">
                  Miền phụ trách
                </label>
                <select
                  value={editSubRegion}
                  onChange={(e) => setEditSubRegion(e.target.value as ManagedRegion)}
                  className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs"
                >
                  {REGION_OPTIONS.map((r) => (
                    <option key={r.key} value={r.key}>
                      {r.label} ({r.key})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#475569]">
                  Trạng thái
                </label>
                <select
                  value={editSubStatus}
                  onChange={(e) =>
                    setEditSubStatus(e.target.value as 'ACTIVE' | 'LOCKED')
                  }
                  className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs"
                >
                  <option value="ACTIVE">ACTIVE (Đang hoạt động)</option>
                  <option value="LOCKED">LOCKED (Tạm khóa)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-[#475569]">
                  Quyền hạn
                </span>
                {ADMIN_PERMISSION_OPTIONS.map((opt) => (
                  <label
                    key={opt.key}
                    className="flex items-center gap-2 text-xs text-[#334155]"
                  >
                    <input
                      type="checkbox"
                      checked={editSubPerms.includes(opt.key)}
                      onChange={(e) =>
                        setEditSubPerms((prev) =>
                          e.target.checked
                            ? [...prev, opt.key]
                            : prev.filter((k) => k !== opt.key),
                        )
                      }
                    />
                    {opt.label}
                  </label>
                ))}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingSubAdmin(null)}
                  className="rounded-lg border border-[#CBD5E1] px-4 py-2 text-xs font-semibold"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleSaveEditSubAdmin}
                  className="rounded-lg bg-[#0F4C81] px-4 py-2 text-xs font-bold text-white"
                >
                  Lưu thay đổi
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
