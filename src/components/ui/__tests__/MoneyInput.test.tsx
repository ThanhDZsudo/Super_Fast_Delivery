import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MoneyInput } from '../MoneyInput';

describe('MoneyInput', () => {
  it('hiển thị số tiền phân cách bằng dấu chấm và parse số nguyên khi nhập/xóa', () => {
    const onValueChange = vi.fn();
    render(
      <MoneyInput
        aria-label="Giá trị khai báo"
        value={5000000}
        onValueChange={onValueChange}
      />,
    );

    const input = screen.getByLabelText('Giá trị khai báo') as HTMLInputElement;
    expect(input.value).toBe('5.000.000');

    fireEvent.change(input, { target: { value: '1250000' } });
    expect(onValueChange).toHaveBeenLastCalledWith(1250000);

    fireEvent.change(input, { target: { value: '1.250.000' } });
    expect(onValueChange).toHaveBeenLastCalledWith(1250000);

    fireEvent.change(input, { target: { value: '' } });
    expect(onValueChange).toHaveBeenLastCalledWith(0);
  });
});
