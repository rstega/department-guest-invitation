import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Building2,
  Calendar,
  ChevronDown,
  ChevronUp,
  History as HistoryIcon,
  RefreshCw,
  Search,
  User,
} from 'lucide-react';
import api from '../services/api';
import { hasPermission } from '../lib/authClient';
import { useI18n } from '../lib/i18nContext';
import { toUserMessage } from '../lib/errors';
import StatusBadge from '../components/StatusBadge';
import Button from '../components/Button';

export default function HistoryPage({ permissions }) {
  const { t } = useI18n();
  const canReadAll = hasPermission(permissions, 'history', 'read_all');

  const [tab, setTab] = useState('visits');
  const [departments, setDepartments] = useState([]);
  const [items, setItems] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [expandedId, setExpandedId] = useState(null);

  const [q, setQ] = useState('');
  const [departmentId, setDepartmentId] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [source, setSource] = useState('ALL');
  const [checkedIn, setCheckedIn] = useState('ALL');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (canReadAll) {
      api
        .get('/departments')
        .then((res) => setDepartments(res.data || []))
        .catch(() => {});
    }
  }, [canReadAll]);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (tab === 'visits') {
        const res = await api.get('/history', {
          params: {
            page,
            limit: 12,
            q: q.trim() || undefined,
            departmentId: canReadAll ? departmentId : undefined,
            status,
            source,
            checkedIn,
            from: from || undefined,
            to: to || undefined,
          },
        });
        setItems(res.data.items || []);
        setTotal(res.data.total || 0);
        setTotalPages(res.data.totalPages || 1);
      } else {
        const res = await api.get('/history/audit-logs');
        setAuditLogs(res.data || []);
      }
    } catch (err) {
      setError(toUserMessage(err, 'Failed to load history.'));
    } finally {
      setLoading(false);
    }
  }, [tab, page, q, departmentId, status, source, checkedIn, from, to, canReadAll]);

  useEffect(() => {
    let active = true;
    const req =
      tab === 'visits'
        ? api.get('/history', {
            params: {
              page,
              limit: 12,
              q: q.trim() || undefined,
              departmentId: canReadAll ? departmentId : undefined,
              status,
              source,
              checkedIn,
              from: from || undefined,
              to: to || undefined,
            },
          })
        : api.get('/history/audit-logs');

    req
      .then((res) => {
        if (!active) return;
        if (tab === 'visits') {
          setItems(res.data.items || []);
          setTotal(res.data.total || 0);
          setTotalPages(res.data.totalPages || 1);
        } else {
          setAuditLogs(res.data || []);
        }
        setError('');
      })
      .catch((err) => {
        if (active) setError(toUserMessage(err, 'Failed to load history.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [tab, page, q, departmentId, status, source, checkedIn, from, to, canReadAll]);

  const handleFilterSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    void loadHistory();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2">
            <HistoryIcon className="w-5 h-5 text-primary" aria-hidden="true" />
            <span>{t('historyTitle')}</span>
          </h1>
          <p className="text-xs text-base-content/70">{t('historySubtitle')}</p>
        </div>

        <div role="tablist" className="tabs tabs-boxed bg-base-100 border border-base-300 p-1">
          <button
            type="button"
            role="tab"
            className={`tab tab-sm gap-1.5 ${tab === 'visits' ? 'tab-active' : ''}`}
            onClick={() => setTab('visits')}
          >
            <HistoryIcon className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {t('visitorRecords')} ({total})
            </span>
          </button>
          <button
            type="button"
            role="tab"
            className={`tab tab-sm gap-1.5 ${tab === 'audit' ? 'tab-active' : ''}`}
            onClick={() => setTab('audit')}
          >
            <Activity className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('activityLog')}</span>
          </button>
        </div>
      </div>

      {tab === 'visits' && (
        <>
          <form
            onSubmit={handleFilterSubmit}
            className="card bg-base-100 border border-base-300 shadow-sm p-4 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
              <div className="sm:col-span-2">
                <div className="input input-bordered input-sm flex items-center gap-2 w-full">
                  <Search className="w-4 h-4 text-base-content/50 shrink-0" aria-hidden="true" />
                  <input
                    type="text"
                    className="grow bg-transparent outline-none"
                    placeholder="Search guest name, phone, FIN, PASS-..."
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                  />
                </div>
              </div>

              {canReadAll && (
                <select
                  className="select select-bordered select-sm w-full"
                  value={departmentId}
                  onChange={(e) => {
                    setDepartmentId(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="ALL">All Departments</option>
                  {departments.map((d) => (
                    <option key={d._id} value={d._id}>
                      {d.name} ({d.code})
                    </option>
                  ))}
                </select>
              )}

              <select
                className="select select-bordered select-sm w-full"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
              >
                <option value="ALL">All Statuses</option>
                <option value="approved">Approved</option>
                <option value="pending">Pending</option>
                <option value="sent_back">Sent Back</option>
                <option value="rejected">Denied</option>
              </select>

              <select
                className="select select-bordered select-sm w-full"
                value={source}
                onChange={(e) => {
                  setSource(e.target.value);
                  setPage(1);
                }}
              >
                <option value="ALL">All Sources</option>
                <option value="department">Dept Invitation</option>
                <option value="door_request">Door Request</option>
              </select>

              <select
                className="select select-bordered select-sm w-full"
                value={checkedIn}
                onChange={(e) => {
                  setCheckedIn(e.target.value);
                  setPage(1);
                }}
              >
                <option value="ALL">Any Check-In</option>
                <option value="true">Checked In</option>
                <option value="false">Not Checked In</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap text-xs">
                <span className="text-base-content/60 font-medium">From:</span>
                <input
                  type="date"
                  className="input input-bordered input-xs"
                  value={from}
                  onChange={(e) => {
                    setFrom(e.target.value);
                    setPage(1);
                  }}
                />
                <span className="text-base-content/60 font-medium">To:</span>
                <input
                  type="date"
                  className="input input-bordered input-xs"
                  value={to}
                  onChange={(e) => {
                    setTo(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
              <div className="flex gap-2">
                <Button type="submit" size="sm" variant="primary">
                  Apply Filters
                </Button>
                <button type="button" className="btn btn-sm btn-ghost gap-1" onClick={loadHistory}>
                  <RefreshCw className="w-3.5 h-3.5" />
                  Refresh
                </button>
              </div>
            </div>
          </form>

          {loading ? (
            <div className="py-12 text-center text-base-content/60">
              <span className="loading loading-spinner loading-md" />
            </div>
          ) : error ? (
            <div role="alert" className="alert alert-error text-sm justify-between">
              <span>{error}</span>
              <Button size="sm" variant="ghost" onClick={loadHistory}>
                Retry
              </Button>
            </div>
          ) : items.length === 0 ? (
            <div className="card bg-base-100 border border-dashed border-base-300 p-10 text-center text-sm text-base-content/60">
              No matching historical visitor records found.
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((inv) => {
                const isOpen = expandedId === inv._id;
                return (
                  <div key={inv._id} className="card bg-base-100 border border-base-300 shadow-sm">
                    <div className="card-body p-4 gap-3">
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="badge badge-primary badge-soft gap-1 font-semibold">
                              <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                              {inv.departmentId?.name || 'Department'} ({inv.departmentId?.code || 'DEPT'})
                            </span>
                            {inv.source === 'door_request' && (
                              <span className="badge badge-info badge-sm">Door Request</span>
                            )}
                            <span className="text-xs text-base-content/60 flex items-center gap-1">
                              <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                              {new Date(inv.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <div className="font-bold">{inv.groupName || inv.purpose}</div>
                          <div className="text-xs text-base-content/70">
                            Host: {inv.createdByName || 'Staff'} • Reviewed by:{' '}
                            {inv.reviewedByName || '—'}
                          </div>
                        </div>
                        <StatusBadge status={inv.status} />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {(inv.guests || []).map((g) => (
                          <div
                            key={g._id}
                            className="flex items-center justify-between gap-2.5 rounded-lg bg-base-200/60 border border-base-300 px-3 py-2 text-sm"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {g.photoDataUrl ? (
                                <img
                                  src={g.photoDataUrl}
                                  alt={g.fullName}
                                  className="w-9 h-11 rounded object-cover border border-base-300 shrink-0"
                                />
                              ) : (
                                <div className="w-9 h-11 rounded bg-base-100 border border-base-300 flex items-center justify-center shrink-0">
                                  <User className="w-4 h-4 text-base-content/40" aria-hidden="true" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="font-semibold truncate">{g.fullName}</div>
                                <div className="text-xs font-mono text-base-content/70 truncate">
                                  {[g.idType?.toUpperCase(), g.idNumber, g.phoneNumber].filter(Boolean).join(' • ')}
                                </div>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              {g.passToken && (
                                <div className="badge badge-primary badge-soft badge-xs font-mono font-bold mb-1">
                                  {g.passToken}
                                </div>
                              )}
                              <div className="text-[11px] font-medium">
                                {g.checkedIn ? (
                                  <span className="text-success">
                                    In {g.checkedInAt ? new Date(g.checkedInAt).toLocaleTimeString() : ''}
                                  </span>
                                ) : (
                                  <span className="text-base-content/50">Not Checked In</span>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="button"
                          className="btn btn-xs btn-ghost gap-1"
                          onClick={() => setExpandedId(isOpen ? null : inv._id)}
                        >
                          {isOpen ? (
                            <>
                              <ChevronUp className="w-3.5 h-3.5" />
                              Hide Audit Timeline ({inv.auditLogs?.length || 0})
                            </>
                          ) : (
                            <>
                              <ChevronDown className="w-3.5 h-3.5" />
                              Audit Timeline ({inv.auditLogs?.length || 0})
                            </>
                          )}
                        </button>
                      </div>

                      {isOpen && (
                        <div className="border-t border-base-300 pt-3 space-y-1.5">
                          {(inv.auditLogs || []).length === 0 ? (
                            <p className="text-xs text-base-content/60">No audit entries recorded.</p>
                          ) : (
                            inv.auditLogs.map((log) => (
                              <div
                                key={log._id}
                                className="flex flex-wrap items-center justify-between gap-2 text-xs bg-base-200/50 rounded-lg px-3 py-1.5"
                              >
                                <div>
                                  <span className="badge badge-xs badge-outline font-mono uppercase mr-2">
                                    {log.action}
                                  </span>
                                  <span>{log.details}</span>
                                </div>
                                <div className="text-base-content/60 font-mono">
                                  {log.performedByName} • {new Date(log.createdAt).toLocaleString()}
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-base-content/70">
                  Page {page} of {totalPages} ({total} total)
                </span>
                <div className="join">
                  <button
                    type="button"
                    className="btn btn-sm join-item"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm join-item"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {tab === 'audit' && (
        <div className="card bg-base-100 border border-base-300 shadow-sm overflow-x-auto">
          {loading ? (
            <div className="py-12 text-center">
              <span className="loading loading-spinner loading-md" />
            </div>
          ) : auditLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-base-content/60">No activity logs yet.</div>
          ) : (
            <table className="table table-sm">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Action</th>
                  <th>Actor</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => (
                  <tr key={log._id}>
                    <td className="font-mono text-xs whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td>
                      <span className="badge badge-sm badge-outline font-mono">{log.action}</span>
                    </td>
                    <td className="text-xs">
                      <div className="font-semibold">{log.performedByName}</div>
                      {log.performedByRole && (
                        <div className="text-base-content/60">{log.performedByRole}</div>
                      )}
                    </td>
                    <td className="text-sm">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
