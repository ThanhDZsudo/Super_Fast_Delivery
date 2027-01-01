import { useCallback, useEffect, useState } from 'react';
import { useAuthStore } from '../context/AuthStoreContext';
import { apiRequest } from '../services/apiClient';
import type { OrderSummaryDto, ShipmentLeg } from '../domain/types';

export interface DriverProfileSyncDto {
  id: string;
  userId: string;
  homeProvinceId: string;
  homeHubId: string;
  vehicleType: string;
  plateNumber: string;
  licenseNumber: string;
  maxWeightKg: number;
  maxVolumeCbm: number;
  available?: boolean;
  isAvailable?: boolean;
}

export interface DriverUserSyncDto {
  id: string;
  email: string;
  phone: string;
  fullName: string;
  role: string;
  accountStatus: string;
}

export interface B2b2cSyncPayload {
  legs: ShipmentLeg[];
  orderSummaries: Record<string, OrderSummaryDto>;
  hubStocks: Record<string, number>;
  driverProfiles: DriverProfileSyncDto[];
  driverUsers: DriverUserSyncDto[];
}

export function useB2b2cSync() {
  const { serverBaseUrl } = useAuthStore();
  const [data, setData] = useState<B2b2cSyncPayload>({
    legs: [],
    orderSummaries: {},
    hubStocks: {},
    driverProfiles: [],
    driverUsers: [],
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<Partial<B2b2cSyncPayload>>(serverBaseUrl, '/api/b2b2c/sync');
      setData({
        legs: res.legs ?? [],
        orderSummaries: res.orderSummaries ?? {},
        hubStocks: res.hubStocks ?? {},
        driverProfiles: res.driverProfiles ?? [],
        driverUsers: res.driverUsers ?? [],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được dữ liệu điều phối B2B2C.');
    } finally {
      setLoading(false);
    }
  }, [serverBaseUrl]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { ...data, setData, loading, error, reload };
}
