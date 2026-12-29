import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { OmniLogiXStoreProvider, useOmniLogiXStore } from '../../../store/OmniLogiXContext';
import { useEffect } from 'react';
import { OrdersManagePage } from '../OrdersManagePage';
import { BulkImportPage } from '../BulkImportPage';
import { CustomerDashboardPage } from '../CustomerDashboardPage';
import { CustomerCodPage } from '../CustomerCodPage';
import { AddressesPage } from '../AddressesPage';

function CustomerAuthWrapper({ children }: { children: React.ReactNode }) {
  const { loginWithCredentials } = useOmniLogiXStore();
  useEffect(() => {
    loginWithCredentials('shop.minhanh@superfast.vn', 'SfdCustomer@2026!');
  }, [loginWithCredentials]);
  return <>{children}</>;
}

function FreshCustomerAuthWrapper({ children }: { children: React.ReactNode }) {
  const { registerCustomer } = useOmniLogiXStore();
  useEffect(() => {
    registerCustomer({
      fullName: 'Nguyễn Tiến Thành',
      email: 'thanh.newb2c@superfast.vn',
      phone: '0368318206',
      password: 'ThanhPassword@2026!',
      tier: 'INDIVIDUAL',
    });
  }, [registerCustomer]);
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
    expect(screen.getByRole('button', { name: /Sửa địa chỉ/i })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: /Hủy đơn/i })).not.toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /In nhãn PDF khổ A5\/A6/i }));
    expect(screen.getByText(/Xem trước & In Phiếu gửi hàng chuẩn A5 \/ A6/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Đóng hộp thoại/i }));

    fireEvent.click(screen.getByText('SFD-2612-88412'));
    expect(screen.getByRole('button', { name: /Sửa địa chỉ/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Hủy đơn/i })).toBeDisabled();
    expect(screen.getByText(/SUPER FAST DELIVERY/i)).toBeInTheDocument();
  });

  it('starts empty on /portal/orders/import without fake prefilled rows and validates sample preview on demand', () => {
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
    expect(screen.getByText(/Chưa có tệp Excel \/ CSV nào được tải lên/i)).toBeInTheDocument();
    expect(screen.getByText(/Tất cả \(0\)/i)).toBeInTheDocument();

    // Only when user clicks optional preview button does sample validation populate
    fireEvent.click(screen.getByRole('button', { name: /Xem thử dữ liệu mẫu/i }));
    expect(screen.getByText(/Dòng lỗi cần sửa/i)).toBeInTheDocument();
    expect(screen.getByText(/Không khớp Mốc Tỉnh/i)).toBeInTheDocument();
  });

  it('starts a brand-new registered customer with 0 orders, 0 COD, and 0 saved addresses instead of leaking 90 seeded records', () => {
    render(
      <OmniLogiXStoreProvider>
        <FreshCustomerAuthWrapper>
          <MemoryRouter initialEntries={['/portal/dashboard']}>
            <Routes>
              <Route path="/portal/dashboard" element={<CustomerDashboardPage />} />
              <Route path="/portal/orders" element={<OrdersManagePage />} />
              <Route path="/portal/cod-settlements" element={<CustomerCodPage />} />
              <Route path="/portal/addresses" element={<AddressesPage />} />
            </Routes>
          </MemoryRouter>
        </FreshCustomerAuthWrapper>
      </OmniLogiXStoreProvider>,
    );

    expect(screen.getByText(/Tổng vận đơn của bạn/i)).toBeInTheDocument();
    expect(screen.getAllByText('0 đơn').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('0.0%')).toBeInTheDocument();
    expect(screen.getByText(/Khách hàng Cá nhân B2C/i)).toBeInTheDocument();
    expect(screen.getByText(/Chưa có phiên đối soát COD nào/i)).toBeInTheDocument();
    expect(screen.queryByText(/86\.400\.000/)).not.toBeInTheDocument();
    expect(screen.queryByText(/COD-202612-18/)).not.toBeInTheDocument();
    expect(screen.queryByText(/SFD-2612-88412/)).not.toBeInTheDocument();
  });

  it('isolates /portal/orders, /portal/cod-settlements, and /portal/addresses for a newly registered account', () => {
    render(
      <OmniLogiXStoreProvider>
        <FreshCustomerAuthWrapper>
          <MemoryRouter initialEntries={['/portal/orders']}>
            <Routes>
              <Route path="/portal/orders" element={<OrdersManagePage />} />
              <Route path="/portal/cod-settlements" element={<CustomerCodPage />} />
              <Route path="/portal/addresses" element={<AddressesPage />} />
            </Routes>
          </MemoryRouter>
        </FreshCustomerAuthWrapper>
      </OmniLogiXStoreProvider>,
    );
    expect(screen.getByText(/Bạn chưa có vận đơn nào/i)).toBeInTheDocument();
    expect(screen.queryByText(/SFD-2612-88412/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: /Ví COD & Đối soát/i }));
    expect(screen.getByText(/Chưa liên kết ngân hàng/i)).toBeInTheDocument();
    expect(screen.getByText(/Chỉ áp dụng cho Hạng Doanh nghiệp B2B/i)).toBeInTheDocument();
    expect(screen.queryByText(/COD-202612-18/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: /Sổ địa chỉ/i }));
    expect(screen.getByText(/Danh sách địa chỉ đã lưu \(0\)/i)).toBeInTheDocument();
    expect(screen.queryByText(/Shop Minh Anh/i)).not.toBeInTheDocument();
  });

  it('filters customer orders by 4 last phone digits and masks bank account number on COD wallet', () => {
    render(
      <OmniLogiXStoreProvider>
        <CustomerAuthWrapper>
          <MemoryRouter initialEntries={['/portal/orders']}>
            <Routes>
              <Route path="/portal/orders" element={<OrdersManagePage />} />
              <Route path="/portal/cod-settlements" element={<CustomerCodPage />} />
            </Routes>
          </MemoryRouter>
        </CustomerAuthWrapper>
      </OmniLogiXStoreProvider>,
    );

    const last4Input = screen.getByLabelText(/Lọc theo 4 số cuối số điện thoại/i);
    fireEvent.change(last4Input, { target: { value: '4321' } });
    expect(screen.getAllByText('SFD-2612-88412').length).toBeGreaterThanOrEqual(1);

    fireEvent.change(last4Input, { target: { value: '9999' } });
    expect(
      screen.getByText(/Không tìm thấy vận đơn khớp bộ lọc hiện tại/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: /Ví COD & Đối soát/i }));
    expect(screen.getByText(/\*\*\*\*7890/)).toBeInTheDocument();
    expect(screen.queryByText(/0011004567890/)).not.toBeInTheDocument();
  });
});
