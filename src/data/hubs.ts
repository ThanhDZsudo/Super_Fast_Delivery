import type { Hub } from '../types/domain';
import realHubsData from './realHubs34.json';

// Danh sách kho tổng & bưu cục thực tế tại 34 Tỉnh/Thành phố Việt Nam
// (Dữ liệu địa chỉ & tọa độ xác minh từ OpenStreetMap / Bưu điện tỉnh / Viettel Post — không sinh địa chỉ giả).
export const INITIAL_HUBS: Hub[] = realHubsData as Hub[];
