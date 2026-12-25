import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('../lib/zbar', () => ({
  decodeQrFile: vi.fn(),
  startCameraQrScanner: vi.fn(),
}));
import Button from '../components/Button';
import ErrorBoundary from '../components/ErrorBoundary';
import VisitorClearanceCard from '../components/VisitorClearanceCard';
import StayValidityCard from '../components/StayValidityCard';
import Login from '../pages/Login';
import App from '../App';
import Navbar from '../components/Navbar';
import { LanguageProvider } from '../lib/i18n';
import { parseFaydaQr } from '../lib/fayda';
import { parseMrz } from '../lib/mrz';
import api, { normalizeApiBaseUrl } from '../services/api';

const SAMPLE_FAYDA =
  'UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ__73v_-BiOh_AAA:DLT:Selamawit Tadesse:V:1:G:F:A:FIN445566:D:1994/08/21:SIGN:jwt';

describe('Frontend parsers: Fayda QR & Passport MRZ', () => {
  it('extracts photo data URL and identity fields from Fayda QR', () => {
    const res = parseFaydaQr(SAMPLE_FAYDA);
    expect(res?.name).toBe('Selamawit Tadesse');
    expect(res?.fin).toBe('FIN445566');
    expect(res?.sex).toBe('F');
    expect(res?.dateOfBirth).toBe('1994-08-21');
    expect(res?.photoDataUrl).toMatch(/^data:image\/webp;base64,/);
  });

  it('parses TD3 passport MRZ', () => {
    const mrz = [
      'P<ETHTADESSE<<SELEMAWIT<<<<<<<<<<<<<<<<<<<<<',
      'EP76543210ETH9408211F3101015<<<<<<<<<<<<<<02',
    ].join('\n');
    const res = parseMrz(mrz);
    expect(res?.documentType).toBe('passport');
    expect(res?.documentNumber).toBe('EP7654321');
    expect(res?.nationality).toBe('ETH');
  });
});

describe('UI primitives: Button & ErrorBoundary', () => {
  it('locks Button during loading and blocks click', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Save
      </Button>
    );
    const btn = screen.getByRole('button', { name: /save/i });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute('aria-busy', 'true');
    await user.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('catches child errors in ErrorBoundary and recovers on Retry', async () => {
    const user = userEvent.setup();
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    let shouldThrow = true;
    function Buggy() {
      if (shouldThrow) throw new Error('Boom');
      return <div>Recovered view</div>;
    }

    render(
      <ErrorBoundary title="Test section error">
        <Buggy />
      </ErrorBoundary>
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Test section error');
    shouldThrow = false;
    await user.click(screen.getByRole('button', { name: /retry/i }));
    expect(screen.getByText('Recovered view')).toBeInTheDocument();
    spy.mockRestore();
  });
});

describe('VisitorClearanceCard (photo + status, no name tag)', () => {
  it('shows photo, details, target department, and ALLOWED IN for approved visitor', async () => {
    const user = userEvent.setup();
    const onCheckIn = vi.fn();
    const verdict = {
      clearance: 'WELCOME',
      welcome: true,
      headline: 'WELCOME TO PREMISE — CLEARED FOR ENTRY',
      detail: 'Authorized to proceed to Engineering.',
      guest: {
        _id: 'g1',
        fullName: 'Selamawit Tadesse',
        idType: 'fayda',
        idNumber: 'FIN445566',
        dateOfBirth: '1994-08-21',
        sex: 'F',
        nationality: 'ETH',
        passToken: 'PASS-1A2B3C',
        photoDataUrl: 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=',
      },
      invitation: {
        purpose: 'System Audit',
        scheduledDate: '2026-12-23T12:00:00Z',
        createdByName: 'Eng Lead',
        departmentId: { name: 'Engineering', code: 'ENG', building: 'Block A', floor: '2nd Floor' },
      },
    };

    render(<VisitorClearanceCard verdict={verdict} canCheckIn onCheckIn={onCheckIn} />);

    expect(screen.getByText(/WELCOME TO PREMISE/i)).toBeInTheDocument();
    expect(screen.getByText('ALLOWED IN')).toBeInTheDocument();
    expect(screen.getByAltText(/Selamawit Tadesse/i)).toBeInTheDocument();
    expect(screen.getByText(/FIN445566/)).toBeInTheDocument();
    expect(screen.getByText(/Engineering \(ENG\)/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /confirm check-in/i }));
    expect(onCheckIn).toHaveBeenCalledTimes(1);
  });

  it('shows NOT WELCOME — ENTRY DENIED for rejected visitor', () => {
    const verdict = {
      clearance: 'DENIED',
      welcome: false,
      headline: 'NOT WELCOME — ENTRY DENIED',
      detail: 'Rejected at gate review.',
      guest: { fullName: 'Blocked Visitor', idType: 'passport', idNumber: 'EP0001' },
      invitation: {
        purpose: 'Unverified visit',
        departmentId: { name: 'HR', code: 'HR' },
      },
    };
    render(<VisitorClearanceCard verdict={verdict} />);
    expect(screen.getByText(/NOT WELCOME — ENTRY DENIED/i)).toBeInTheDocument();
    expect(screen.getByText('HOLD / DO NOT ADMIT')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /confirm check-in/i })).not.toBeInTheDocument();
  });
});

describe('StayValidityCard (Green / Yellow / Red traffic-light card)', () => {
  it('renders green, yellow, and red traffic-light cards with stay dates', () => {
    const baseInv = {
      purpose: 'Audit',
      approvedAt: '2026-12-24T08:00:00Z',
      validUntil: new Date(Date.now() + 3 * 3600 * 1000).toISOString(),
      departmentId: { name: 'Engineering', code: 'ENG' },
    };

    const { rerender } = render(
      <StayValidityCard
        data={{
          trafficColor: 'green',
          stayStatus: 'VALID',
          headline: 'VALID STAY',
          guest: { fullName: 'Abebe B.', passToken: 'PASS-GREEN1', checkedIn: true },
          invitation: baseInv,
        }}
      />
    );
    expect(document.querySelector('[data-traffic="green"]')).toBeInTheDocument();
    expect(screen.getByText('PASS-GREEN1')).toBeInTheDocument();

    rerender(
      <StayValidityCard
        data={{
          trafficColor: 'yellow',
          stayStatus: 'PENDING',
          headline: 'PENDING APPROVAL',
          guest: { fullName: 'Abebe B.', passToken: 'PASS-YELLW1', checkedIn: false },
          invitation: baseInv,
        }}
      />
    );
    expect(document.querySelector('[data-traffic="yellow"]')).toBeInTheDocument();

    rerender(
      <StayValidityCard
        data={{
          trafficColor: 'red',
          stayStatus: 'EXPIRED',
          headline: 'STAY EXPIRED',
          guest: { fullName: 'Abebe B.', passToken: 'PASS-RED123', checkedIn: true },
          invitation: { ...baseInv, validUntil: new Date(Date.now() - 60000).toISOString() },
        }}
      />
    );
    expect(document.querySelector('[data-traffic="red"]')).toBeInTheDocument();
  });
});

describe('Login page & Amharic + Responsive Navbar', () => {
  it('toggles password visibility, language to Amharic, and triggers lookup/kiosk callbacks', async () => {
    const user = userEvent.setup();
    const onOpenLookup = vi.fn();
    const onOpenKiosk = vi.fn();
    render(
      <LanguageProvider>
        <Login onLogin={vi.fn()} onOpenLookup={onOpenLookup} onOpenKiosk={onOpenKiosk} />
      </LanguageProvider>
    );

    expect(screen.getByRole('img', { name: /gbi visitor portal logo/i })).toHaveAttribute(
      'src',
      '/logo.png'
    );

    const toggle = screen.getByRole('button', { name: /show password/i });
    await user.click(toggle);
    expect(screen.getByRole('button', { name: /hide password/i })).toBeInTheDocument();

    // Switch to Amharic
    await user.click(screen.getByRole('button', { name: /አማርኛ/i }));
    expect(screen.getByText(/GBI የእንግዳ መግቢያ ፖርታል/i)).toBeInTheDocument();

    // Switch back to English
    await user.click(screen.getByRole('button', { name: /english/i }));

    await user.click(screen.getByRole('button', { name: /visitor\? check your pass code status/i }));
    expect(onOpenLookup).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: /security guard pin kiosk/i }));
    expect(onOpenKiosk).toHaveBeenCalledTimes(1);
  });

  it('renders Navbar mobile drawer toggle and switches tabs cleanly', async () => {
    const user = userEvent.setup();
    const setActiveTab = vi.fn();
    render(
      <LanguageProvider>
        <Navbar
          user={{ fullName: 'Lead Security', role: 'security', roleName: 'Lead Security' }}
          permissions={{
            gate: ['verify', 'checkin', 'request_entry'],
            history: ['read_all'],
            guard_kiosk: ['manage_token'],
          }}
          activeTab="gate"
          setActiveTab={setActiveTab}
          onLogout={vi.fn()}
          onSwitchToKiosk={vi.fn()}
          onLockGuard={vi.fn()}
          theme="corporate"
          onToggleTheme={vi.fn()}
        />
      </LanguageProvider>
    );

    const navLogos = document.querySelectorAll('img[src="/logo.png"]');
    expect(navLogos.length).toBeGreaterThanOrEqual(2);

    await user.click(screen.getByRole('button', { name: /open navigation menu/i }));
    const historyBtns = screen.getAllByRole('button', { name: /history/i });
    await user.click(historyBtns[0]);
    expect(setActiveTab).toHaveBeenCalledWith('history');
  });
});

describe('API base URL normalization', () => {
  it('defaults to /api when unset or blank', () => {
    expect(normalizeApiBaseUrl(undefined)).toBe('/api');
    expect(normalizeApiBaseUrl('')).toBe('/api');
    expect(normalizeApiBaseUrl('   ')).toBe('/api');
  });

  it('appends /api when omitted and avoids duplicating it', () => {
    expect(normalizeApiBaseUrl('http://localhost:5000')).toBe('http://localhost:5000/api');
    expect(normalizeApiBaseUrl('https://example.com/')).toBe('https://example.com/api');
    expect(normalizeApiBaseUrl('https://example.com/api')).toBe('https://example.com/api');
    expect(normalizeApiBaseUrl('https://example.com/api/')).toBe('https://example.com/api');
    expect(normalizeApiBaseUrl('/api')).toBe('/api');
    expect(normalizeApiBaseUrl('/api/')).toBe('/api');
  });
});

describe('App session hydration', () => {
  it('hydrates via /session (not /me) and renders Login when unauthenticated', async () => {
    const getSpy = vi.spyOn(api, 'get').mockResolvedValueOnce({
      data: { authenticated: false, user: null, permissions: {} },
    });

    render(<App />);

    expect(await screen.findByRole('button', { name: /sign in/i })).toBeInTheDocument();
    expect(getSpy).toHaveBeenCalledWith(
      '/session',
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
    expect(getSpy).not.toHaveBeenCalledWith('/me');

    getSpy.mockRestore();
  });
});
