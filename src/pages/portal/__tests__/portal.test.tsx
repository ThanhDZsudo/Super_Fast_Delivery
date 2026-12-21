import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { OmniLogiXStoreProvider, useOmniLogiXStore } from '../../../store/OmniLogiXContext';
import { useEffect } from 'react';
import { OrdersManagePage } from '../OrdersManagePage';
import { BulkImportPage } from '../BulkImportPage';

function CustomerAuthWrapper({ children }: { children: React.ReactNode }) {
  const { loginDemoRole } = useOmniLogiXStore();
  useEffect(() => {
    loginDemoRole('CUSTOMER');
  }, [loginDemoRole]);
  return <>{children}</>;
}

describe('Customer Portal Workflows (Orders, A5/A6 Label, FR-09 Lock & Excel Import)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('enforces FR-09 edit/cancel lock cleanly and previews A5/A6 Barcode & QR label', () => {
    render(
      <OmniLogiXStoreProvider>
        <CustomerAuthWrapper>
          <MemoryRouter initialEntries={['/portal/orders/ord-4']}>
            <Routes>
              <Route path="/portal/orders" element={<OrdersManagePage />} />
              <Route path="/portal/orders/:id" element={<OrdersManagePage />} />
            </Routes>
          </MemoryRouter>
        </CustomerAuthWrapper>
      </OmniLogiXStoreProvider>,
    );

    expect(screen.getByText(/Quản lý vận đơn Đường bộ/i)).toBeInTheDocument();
    // Deep link /portal/orders/ord-4 loads OLX-2612-88501 (CREATED) with Edit/Cancel enabled
    expect(screen.getByRole('button', { name: /Sửa địa chỉ/i })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: /Hủy đơn/i })).not.toBeDisabled();

    // Open A5/A6 label preview modal cleanly without native window.print() block
    fireEvent.click(screen.getByRole('button', { name: /In nhãn PDF khổ A5\/A6/i }));
    expect(screen.getByText(/Xem trước & In Phiếu gửi hàng chuẩn A5 \/ A6/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Đóng hộp thoại/i }));

    // Click IN_ORIGIN_HUB / LINEHAUL order OLX-2612-88412 -> Edit/Cancel disabled per FR-09
    fireEvent.click(screen.getByText('OLX-2612-88412'));
    expect(screen.getByRole('button', { name: /Sửa địa chỉ/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Hủy đơn/i })).toBeDisabled();
    expect(screen.getByText(/OMNILOGIX ROAD FREIGHT/i)).toBeInTheDocument();
  });

  it('loads demo 100-row Excel validation preview and highlights cell errors on /portal/orders/import', () => {
    render(
      <OmniLogiXStoreProvider>
        <CustomerAuthWrapper>
          <MemoryRouter initialEntries={['/portal/orders/import']}>
            <Routes>
              <Route path="/portal/orders/import" element={<BulkImportPage />} />
            </Routes>
          </MemoryRouter>
        </CustomerAuthWrapper>
      </OmniLogiXStoreProvider>,
    );

    expect(screen.getByText(/Nhập vận đơn Đường bộ hàng loạt/i)).toBeInTheDocument();
    expect(screen.getByText(/Dòng lỗi cần sửa/i)).toBeInTheDocument();
    expect(screen.getByText(/Không khớp Mốc Tỉnh/i)).toBeInTheDocument();
  });
});
