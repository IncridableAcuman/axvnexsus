import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { RegisterPage } from '../RegisterPage';
import { ThemeProvider } from '@/shared/theme/ThemeProvider';

const renderPage = () =>
  render(
    <ThemeProvider defaultTheme="light">
      <MemoryRouter initialEntries={['/register']}>
        <Routes>
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/login" element={<div>LOGIN PAGE</div>} />
          <Route path="/" element={<div>HOME PAGE</div>} />
        </Routes>
      </MemoryRouter>
    </ThemeProvider>
  );

describe('RegisterPage (public registration is closed)', () => {
  it('explains that self-registration is closed', () => {
    renderPage();
    expect(screen.getByRole('heading', { name: 'Ommaviy ro‘yxatdan o‘tish yopiq' })).toBeInTheDocument();
    expect(screen.getByText(/1\. Mentorlar hisobi/)).toBeInTheDocument();
    expect(screen.getByText(/2\. O‘quvchilar hisobi/)).toBeInTheDocument();
    expect(screen.getByText(/3\. Xavfsiz kirish/)).toBeInTheDocument();
  });

  it('does not expose a registration form or password fields', () => {
    const { container } = renderPage();
    expect(container.querySelector('form')).toBeNull();
    expect(container.querySelector('input[type="password"]')).toBeNull();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('CTA links are real links and do not nest buttons inside anchors', () => {
    const { container } = renderPage();
    const login = screen.getByRole('link', { name: /Tizimga kirish \(HEMIS ID bilan\)/ });
    expect(login).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'Bosh sahifaga qaytish' })).toHaveAttribute('href', '/');
    expect(container.querySelector('a button, button a')).toBeNull();
  });

  it('navigates to the login page', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('link', { name: /Tizimga kirish \(HEMIS ID bilan\)/ }));
    expect(screen.getByText('LOGIN PAGE')).toBeInTheDocument();
  });

  it('navigates back home from both home links', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('link', { name: /Asosiy sahifaga qaytish/ }));
    expect(screen.getByText('HOME PAGE')).toBeInTheDocument();
  });

  it('renders the theme toggle', () => {
    renderPage();
    expect(screen.getByRole('button', { name: 'Mavzuni o‘zgartirish' })).toBeInTheDocument();
  });
});
