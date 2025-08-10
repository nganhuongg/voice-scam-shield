'use client';

import React, { useEffect, useMemo, useState } from "react";

/**
 * ============================
 *  Dashboard: Call Reports
 *  - Table (desktop) + Card (mobile)
 *  - Loading skeleton
 *  - Empty state
 *  - Modal details (transcript)
 *  - Filters: date, risk (based on BOTH scamRisk and spoofRisk)
 *  - Sort by date (newest first default), can toggle
 *  - Progress bars colored same as Monitor:
 *      >= 60% -> red (bg-red-500)
 *      >= 30% -> yellow (bg-yellow-500)
 *      <  30% -> green (bg-green-500)
 * ============================
 */

/**
 * Type for one call record.
 * Note: When real backend is ready, API should return object with the same shape.
 */
type CallRecord = {
  id: number;
  date: string; // ISO string
  caller: string;
  duration: string;
  scamRisk: number;   // 0..100
  spoofRisk: number;  // 0..100
  transcript: string;
};

/* -----------------------
   Helpers: color & classification
   ----------------------- */

/**
 * Returns progress bar class (and text color) according to monitor's rule:
 * >=60 -> red, >=30 -> yellow, else -> green
 */
function getBarColorClass(value: number) {
  if (value >= 60) return "bg-red-500";
  if (value >= 30) return "bg-yellow-500";
  return "bg-green-500";
}

/**
 * Classify combined risk level:
 * - If either >= 60 => "scam" (danger)
 * - Else if either >= 30 => "caution" (warning)
 * - Else => "safe"
 */
function classifyCombinedRisk(scam: number, spoof: number): "scam" | "caution" | "safe" {
  if (scam >= 60 || spoof >= 60) return "scam";
  if (scam >= 30 || spoof >= 30) return "caution";
  return "safe";
}

/* -----------------------
   Main component
   ----------------------- */

export default function DashboardPage() {
  // ----- data + state -----
  const [calls, setCalls] = useState<CallRecord[] | null>(null); // null = not fetched yet
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & UI state
  const [dateFilter, setDateFilter] = useState<"all" | "today" | "7d">("all");
  const [riskFilter, setRiskFilter] = useState<"all" | "safe" | "caution" | "scam">("all");
  const [search, setSearch] = useState<string>("");
  const [sortNewestFirst, setSortNewestFirst] = useState<boolean>(true); // default: newest first

  // Modal
  const [selectedCall, setSelectedCall] = useState<CallRecord | null>(null);

  /**
   * Fetch data from mock API `/api/calls`.
   * - This is the only place to update when backend is ready:
   *   change URL or add authorization if needed.
   * - Keep error & loading handling.
   */
  useEffect(() => {
    let mounted = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/calls");
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data: CallRecord[] = await res.json();
        if (!mounted) return;
        setCalls(data);
      } catch (e) {
        console.error("Error fetching /api/calls:", e);
        if (!mounted) return;
        setError("Failed to load data. Please check the server or try again.");
        setCalls([]);
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => { mounted = false; };
  }, []);

  /**
   * Build visibleCalls: apply search, date filter, risk filter (using both columns), sort by date.
   */
  const visibleCalls = useMemo(() => {
    if (!calls) return [];

    const now = new Date();

    const filtered = calls
      .filter((c) => {
        // 1) dateFilter: all / today / last 7 days
        if (dateFilter === "today") {
          const d = new Date(c.date);
          return (
            d.getFullYear() === now.getFullYear() &&
            d.getMonth() === now.getMonth() &&
            d.getDate() === now.getDate()
          );
        }
        if (dateFilter === "7d") {
          const d = new Date(c.date);
          const diffDays = (now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24);
          return diffDays <= 7;
        }
        return true;
      })
      .filter((c) => {
        // 2) riskFilter: based on both scamRisk and spoofRisk
        if (riskFilter === "all") return true;
        const lvl = classifyCombinedRisk(c.scamRisk, c.spoofRisk);
        return lvl === riskFilter;
      })
      .filter((c) => {
        // 3) search text: in caller or transcript (case-insensitive)
        if (!search.trim()) return true;
        const q = search.trim().toLowerCase();
        return (
          c.caller.toLowerCase().includes(q) ||
          c.transcript.toLowerCase().includes(q)
        );
      });

    // 4) sort by date
    filtered.sort((a, b) => {
      const ta = new Date(a.date).getTime();
      const tb = new Date(b.date).getTime();
      return sortNewestFirst ? tb - ta : ta - tb;
    });

    return filtered;
  }, [calls, dateFilter, riskFilter, search, sortNewestFirst]);

  /* -----------------------
     Loading skeleton rows
     ----------------------- */
  const SkeletonRows = () => (
    <tbody>
      {Array.from({ length: 6 }).map((_, i) => (
        <tr key={i} className="animate-pulse">
          <td className="px-4 py-3"><div className="h-4 bg-gray-200 rounded w-40"></div></td>
          <td className="px-4 py-3"><div className="h-4 bg-gray-200 rounded w-24 mx-auto"></div></td>
          <td className="px-4 py-3"><div className="h-4 bg-gray-200 rounded w-20 mx-auto"></div></td>
          <td className="px-4 py-3"><div className="h-4 bg-gray-200 rounded w-20 mx-auto"></div></td>
          <td className="px-4 py-3"><div className="h-4 bg-gray-200 rounded w-12 mx-auto"></div></td>
          <td className="px-4 py-3"><div className="h-6 bg-gray-200 rounded w-20 mx-auto"></div></td>
        </tr>
      ))}
    </tbody>
  );

  /* -----------------------
     Render
     ----------------------- */
  return (
    <div className="min-h-screen bg-gray-50 p-6">
      {/* Header */}
      <header className="max-w-6xl mx-auto mb-6">
        <h1 className="text-3xl font-bold text-gray-800">📊 Voice Scam Shield — Dashboard</h1>
        <p className="text-sm text-gray-600 mt-1">
          List of recorded calls. You can filter, search, and view details.
        </p>
      </header>

      {/* Controls */}
      <section className="max-w-6xl mx-auto mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        {/* search */}
        <div className="flex-1">
          <input
            type="text"
            placeholder="Search by Caller or Call Content..."
            className="w-full px-3 py-2 border rounded-md shadow-sm"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {/* date filter */}
        <div>
          <select
            className="px-3 py-2 border rounded-md"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as any)}
          >
            <option value="all">All Dates</option>
            <option value="today">Today</option>
            <option value="7d">Last 7 days</option>
          </select>
        </div>

        {/* risk filter */}
        <div>
          <select
            className="px-3 py-2 border rounded-md"
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value as any)}
          >
            <option value="all">All Risk Levels</option>
            <option value="safe">Safe</option>
            <option value="caution">Caution</option>
            <option value="scam">Danger</option>
          </select>
        </div>

        {/* sort toggle */}
        <div className="ml-auto">
          <button
            onClick={() => setSortNewestFirst(s => !s)}
            className="px-3 py-2 bg-blue-500 text-white rounded-md"
            title="Toggle date sort order"
          >
            Sort: {sortNewestFirst ? "Newest → Oldest" : "Oldest → Newest"}
          </button>
        </div>
      </section>

      {/* Main content */}
      <main className="max-w-6xl mx-auto">
        {/* Error banner */}
        {error && (
          <div className="mb-4 p-4 bg-red-50 border-l-4 border-red-400 text-red-700">
            {error}
          </div>
        )}

        {/* Empty state */}
        {!loading && (!visibleCalls || visibleCalls.length === 0) && (
          <div className="bg-white rounded-md shadow-sm p-8 text-center">
            <div className="text-4xl mb-3">😴</div>
            <div className="text-lg font-semibold">No calls found</div>
            <p className="text-gray-600 mt-2">No data matches the current filters.</p>
          </div>
        )}

        {/* Loading skeleton */}
        {loading && (
          <div className="bg-white rounded-md shadow-sm overflow-hidden">
            <table className="w-full">
              <thead className="bg-gray-100 text-gray-700">
                <tr>
                  <th className="px-4 py-3 text-left">Date/Time</th>
                  <th className="px-4 py-3 text-center">Caller</th>
                  <th className="px-4 py-3 text-center">Scam Risk</th>
                  <th className="px-4 py-3 text-center">Voice Spoof Risk</th>
                  <th className="px-4 py-3 text-center">Duration</th>
                  <th className="px-4 py-3 text-center">Action</th>
                </tr>
              </thead>
              <SkeletonRows />
            </table>
          </div>
        )}
        {/* Table view for md+ */}
        {!loading && visibleCalls.length > 0 && (
          <>
            <div className="hidden md:block bg-white rounded-md shadow-sm overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-100 text-gray-700">
                  <tr>
                    <th className="px-4 py-3 text-left">Date/Time</th>
                    <th className="px-4 py-3 text-center">Caller</th>
                    <th className="px-4 py-3 text-center">Scam Risk</th>
                    <th className="px-4 py-3 text-center">Voice Spoof Risk</th>
                    <th className="px-4 py-3 text-center">Duration</th>
                    <th className="px-4 py-3 text-center">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleCalls.map((c) => (
                    <tr key={c.id} className="border-t hover:bg-gray-50">
                      <td className="px-4 py-3">{new Date(c.date).toLocaleString()}</td>
                      <td className="px-4 py-3 text-center">{c.caller}</td>
                      <td className="px-4 py-3 text-center">
                        <div className="text-sm font-semibold mb-1">{c.scamRisk}%</div>
                        <div className="w-36 h-2 bg-gray-200 rounded-full mx-auto">
                          <div
                            className={`${getBarColorClass(c.scamRisk)} h-2 rounded-full transition-all duration-300`}
                            style={{ width: `${c.scamRisk}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="text-sm font-semibold mb-1">{c.spoofRisk}%</div>
                        <div className="w-36 h-2 bg-gray-200 rounded-full mx-auto">
                          <div
                            className={`${getBarColorClass(c.spoofRisk)} h-2 rounded-full transition-all duration-300`}
                            style={{ width: `${c.spoofRisk}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center">{c.duration}</td>
                      <td className="px-4 py-3 text-center">
                        <button
                          onClick={() => setSelectedCall(c)}
                          className="px-3 py-1 bg-blue-500 hover:bg-blue-600 text-white rounded"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Card list for mobile */}
            <div className="md:hidden space-y-3">
              {visibleCalls.map((c) => {
                const cat = classifyCombinedRisk(c.scamRisk, c.spoofRisk);
                return (
                  <div key={c.id} className="bg-white shadow rounded-lg p-4">
                    <div className="flex justify-between">
                      <div>
                        <div className="text-sm text-gray-500">{new Date(c.date).toLocaleString()}</div>
                        <div className="font-semibold">{c.caller}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm text-gray-500">{c.duration}</div>
                        <button
                          onClick={() => setSelectedCall(c)}
                          className="mt-2 px-3 py-1 bg-blue-500 text-white rounded"
                        >
                          View
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 space-y-2">
                      <div>
                        <div className="text-xs text-gray-500">Scam Risk</div>
                        <div className="font-semibold">{c.scamRisk}%</div>
                        <div className="w-full h-2 bg-gray-200 rounded mt-1">
                          <div
                            className={`${getBarColorClass(c.scamRisk)} h-2 rounded-full`}
                            style={{ width: `${c.scamRisk}%` }}
                          />
                        </div>
                      </div>

                      <div>
                        <div className="text-xs text-gray-500">Voice Spoof Risk</div>
                        <div className="font-semibold">{c.spoofRisk}%</div>
                        <div className="w-full h-2 bg-gray-200 rounded mt-1">
                          <div
                            className={`${getBarColorClass(c.spoofRisk)} h-2 rounded-full`}
                            style={{ width: `${c.spoofRisk}%` }}
                          />
                        </div>
                      </div>

                      <div>
                        <span
                          className={`inline-block px-2 py-1 text-sm rounded ${
                            cat === "scam"
                              ? "bg-red-100 text-red-700"
                              : cat === "caution"
                              ? "bg-yellow-100 text-yellow-700"
                              : "bg-green-100 text-green-700"
                          }`}
                        >
                          {cat === "scam" ? "Danger" : cat === "caution" ? "Caution" : "Safe"}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </main>

      {/* Modal */}
      {selectedCall && (
        <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-50 z-50 p-4">
          <div className="bg-white w-full max-w-2xl rounded-lg shadow-lg p-6">
            <div className="flex justify-between items-start">
              <h2 className="text-xl font-bold">Call Details</h2>
              <button className="text-gray-500" onClick={() => setSelectedCall(null)}>Close</button>
            </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="text-sm text-gray-500">Date</div>
                <div>{new Date(selectedCall.date).toLocaleString()}</div>
              </div>

              <div>
                <div className="text-sm text-gray-500">Caller</div>
                <div>{selectedCall.caller}</div>
              </div>

              <div>
                <div className="text-sm text-gray-500">Duration</div>
                <div>{selectedCall.duration}</div>
              </div>

              <div>
                <div className="text-sm text-gray-500">Scam Risk</div>
                <div
                  className={`${
                    selectedCall.scamRisk >= 60
                      ? "text-red-600"
                      : selectedCall.scamRisk >= 30
                      ? "text-yellow-600"
                      : "text-green-600"
                  } font-semibold`}
                >
                  {selectedCall.scamRisk}%
                </div>
                <div className="w-full bg-gray-200 h-2 rounded-full mt-2">
                  <div
                    className={`${getBarColorClass(selectedCall.scamRisk)} h-2 rounded-full`}
                    style={{ width: `${selectedCall.scamRisk}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="text-sm text-gray-500">Voice Spoof Risk</div>
                <div
                  className={`${
                    selectedCall.spoofRisk >= 60
                      ? "text-red-600"
                      : selectedCall.spoofRisk >= 30
                      ? "text-yellow-600"
                      : "text-green-600"
                  } font-semibold`}
                >
                  {selectedCall.spoofRisk}%
                </div>
                <div className="w-full bg-gray-200 h-2 rounded-full mt-2">
                  <div
                    className={`${getBarColorClass(selectedCall.spoofRisk)} h-2 rounded-full`}
                    style={{ width: `${selectedCall.spoofRisk}%` }}
                  />
                </div>
              </div>

              <div className="sm:col-span-2 mt-2">
                <div className="text-sm text-gray-500">Transcript (saved)</div>
                <div className="mt-2 p-3 bg-gray-50 rounded text-gray-700 whitespace-pre-wrap">
                  {selectedCall.transcript}
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setSelectedCall(null)}
                className="px-4 py-2 bg-gray-500 hover:bg-gray-600 text-white rounded"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
