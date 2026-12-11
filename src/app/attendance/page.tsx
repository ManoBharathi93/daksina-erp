'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { WorkflowSteps } from '@/components/workspace/WorkspaceUI';
import {
  Camera,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Info,
  Calendar,
  Search,
  X,
} from 'lucide-react';

type AttendanceEmployee = { id: string; employeeCode: string; firstName: string; lastName: string; designation: string };

export default function AttendancePage() {
  const [checkType, setCheckType] = useState<'in' | 'out'>('in');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resultMessage, setResultMessage] = useState<{ type: 'success' | 'warning' | 'error'; text: string } | null>(null);
  const [recentRecords, setRecentRecords] = useState<any[]>([]);
  const [currentTime, setCurrentTime] = useState<string>('');
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [employeesList, setEmployeesList] = useState<AttendanceEmployee[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [employeePickerOpen, setEmployeePickerOpen] = useState(false);
  const [employeesLoading, setEmployeesLoading] = useState(false);
  const [employeesError, setEmployeesError] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');

  const videoRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);

  const stopCamera = useCallback(() => {
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    cameraStreamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const closeCamera = useCallback(() => {
    stopCamera();
    setCameraOpen(false);
    setCameraStarting(false);
  }, [stopCamera]);

  const attachPhoto = useCallback((file: File) => {
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setResultMessage(null);
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    if (!cameraOpen) return;

    let cancelled = false;

    const openCamera = async () => {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setCameraError('Live camera access requires localhost or HTTPS. Open this ERP through HTTPS.');
        setCameraStarting(false);
        return;
      }

      try {
        stopCamera();
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        cameraStreamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
      } catch (error) {
        const denied = error instanceof DOMException && error.name === 'NotAllowedError';
        setCameraError(
          denied
            ? 'Camera permission was denied. Allow camera access in the browser, then try again.'
            : 'The camera could not be opened. Check that another application is not using it.',
        );
      } finally {
        if (!cancelled) setCameraStarting(false);
      }
    };

    void openCamera();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [cameraOpen, facingMode, stopCamera]);

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setCurrentTime(now.toTimeString().split(' ')[0] + ' IST');
    };
    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, []);

  const fetchRecords = async () => {
    try {
      const res = await fetch('/api/attendance/list');
      if (res.ok) {
        const data = await res.json();
        setRecentRecords(data.records || []);
      }
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    fetchRecords();
    fetch('/api/auth/me')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.user) {
          setCurrentUser(data.user);
          if (data.user.role !== 'employee' && data.user.access?.attendance?.create) {
            setEmployeesLoading(true);
            fetch('/api/attendance/eligible-employees')
              .then((eRes) => {
                if (!eRes.ok) throw new Error('Could not load eligible employees. Refresh the page to try again.');
                return eRes.json();
              })
              .then((eData) => {
                setEmployeesList(eData.employees || []);
              })
              .catch((error) => setEmployeesError(error instanceof Error ? error.message : 'Could not load employees.'))
              .finally(() => setEmployeesLoading(false));
          }
        }
      });
  }, []);

  const handleOpenCamera = () => {
    setCameraError(null);
    setCameraStarting(true);
    setCameraOpen(true);
  };

  const switchCamera = (mode: 'user' | 'environment') => {
    if (mode === facingMode) return;
    stopCamera();
    setCameraError(null);
    setCameraStarting(true);
    setFacingMode(mode);
  };

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('The camera is still starting. Wait for the preview, then try again.');
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    if (!context) {
      setCameraError('The photograph could not be prepared. Please try again.');
      return;
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setCameraError('The photograph could not be captured. Please try again.');
          return;
        }
        attachPhoto(
          new File([blob], `attendance-${Date.now()}.jpg`, {
            type: 'image/jpeg',
            lastModified: Date.now(),
          }),
        );
        closeCamera();
      },
      'image/jpeg',
      0.92,
    );
  };

  const handleMarkAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setResultMessage({ type: 'error', text: 'Please capture a live shopfloor photograph first.' });
      return;
    }

    const isSupervisorOrAdmin = currentUser?.role !== 'employee' && currentUser?.access?.attendance?.create;

    if (isSupervisorOrAdmin && !selectedEmployeeId) {
      setResultMessage({
        type: 'error',
        text: 'Search for and select an employee before marking attendance.',
      });
      return;
    }

    setSubmitting(true);
    setResultMessage(null);

    const formData = new FormData();
    formData.append('photo', selectedFile);
    formData.append('captureMethod', 'live_camera');
    formData.append('checkType', checkType);
    formData.append('date', new Date().toISOString().split('T')[0]);
    if (selectedEmployeeId) {
      formData.append('employeeId', selectedEmployeeId);
    }

    try {
      const res = await fetch('/api/attendance/mark', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();

      if (!res.ok) {
        setResultMessage({ type: 'error', text: data.error || 'Failed to mark attendance.' });
      } else {
        const isFlagged = data.record?.reviewStatus === 'flagged';
        setResultMessage({
          type: isFlagged ? 'warning' : 'success',
          text: data.message || 'Attendance marked successfully!',
        });
        setSelectedFile(null);
        setPreviewUrl(null);
        fetchRecords();
      }
    } catch {
      setResultMessage({ type: 'error', text: 'Network connection failed while uploading attendance.' });
    } finally {
      setSubmitting(false);
    }
  };

  const matchingEmployees = employeesList.filter((employee) => {
    const query = employeeSearch.trim().toLocaleLowerCase();
    if (!query || selectedEmployeeId) return true;
    const details = `${employee.employeeCode} ${employee.firstName} ${employee.lastName}`.toLocaleLowerCase();
    return query.split(/\s+/).every((part) => details.includes(part));
  }).sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`));
  const selectedEmployee = employeesList.find((employee) => employee.id === selectedEmployeeId);

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl space-y-6">
        {/* Header */}
        <div className="text-center">
          <h1 className="text-2xl font-black text-[#424143] md:text-3xl">Mark attendance</h1>
          <p className="mt-1 text-sm text-zinc-500">
            Capture a live photo to record the start or end of a shift.
          </p>
        </div>

        <WorkflowSteps steps={['Choose employee & shift action', 'Take a live photo', 'Confirm attendance']} />
        {/* Live Digital Clock Badge */}
        <div className="flex items-center justify-center">
          <div className="flex items-center gap-2 rounded-full border border-zinc-300 bg-white px-5 py-2 shadow-sm">
            <Clock className="h-4 w-4 text-[#BC2229]" />
            <span className="text-sm font-bold text-[#424143] tracking-wide font-mono">
              Current time: {currentTime}
            </span>
          </div>
        </div>

        {/* Attendance Submission Card */}
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-md md:p-8">
          {/* Check Type Selector */}
          <div className="grid grid-cols-2 gap-3 mb-6">
            <button
              type="button"
              onClick={() => setCheckType('in')}
              className={`rounded-xl py-3.5 text-center text-sm font-bold transition ${
                checkType === 'in'
                  ? 'bg-emerald-600 text-white shadow-md ring-2 ring-emerald-600 ring-offset-2'
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
              }`}
            >
              <span>CHECK IN (START SHIFT)</span>
            </button>

            <button
              type="button"
              onClick={() => setCheckType('out')}
              className={`rounded-xl py-3.5 text-center text-sm font-bold transition ${
                checkType === 'out'
                  ? 'bg-[#BC2229] text-white shadow-md ring-2 ring-[#BC2229] ring-offset-2'
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
              }`}
            >
              <span>CHECK OUT (END SHIFT)</span>
            </button>
          </div>

          {resultMessage && (
            <div
              className={`mb-6 flex items-start gap-3 rounded-xl p-4 text-sm ${
                resultMessage.type === 'success'
                  ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                  : resultMessage.type === 'warning'
                  ? 'border border-amber-300 bg-amber-50 text-amber-900'
                  : 'border border-red-200 bg-red-50 text-[#BC2229]'
              }`}
            >
              {resultMessage.type === 'success' ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" />
              ) : resultMessage.type === 'warning' ? (
                <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
              ) : (
                <AlertTriangle className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
              )}
              <div className="text-xs md:text-sm font-medium">{resultMessage.text}</div>
            </div>
          )}

          <form onSubmit={handleMarkAttendance} className="space-y-6">
            {/* Supervisor Employee Selector for Wage Workers */}
            {(currentUser?.role !== 'employee' && currentUser?.access?.attendance?.create) && (
              <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-4 shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <label htmlFor="attendance-employee-search" className="text-xs font-bold uppercase tracking-wider text-[#424143]">
                    Find employee
                  </label>
                  <span className="rounded bg-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                    Team attendance
                  </span>
                </div>
                <div onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) setEmployeePickerOpen(false);
                }}>
                  <div className="relative">
                    <Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                    <input
                      id="attendance-employee-search"
                      type="search"
                      autoComplete="off"
                      value={employeeSearch}
                      onFocus={() => setEmployeePickerOpen(true)}
                      onChange={(event) => {
                        setEmployeeSearch(event.target.value);
                        setSelectedEmployeeId('');
                        setEmployeePickerOpen(true);
                      }}
                      placeholder="Search by name or employee code"
                      className="w-full rounded-lg border border-zinc-300 bg-white py-2.5 pl-10 pr-3 text-sm font-semibold text-zinc-800 focus:border-[#BC2229] focus:outline-none focus:ring-2 focus:ring-[#BC2229]/30"
                    />
                  </div>
                  {employeePickerOpen && !selectedEmployeeId && (
                    <div className="mt-2 max-h-64 overflow-y-auto rounded-lg border border-zinc-200 bg-white shadow-sm" aria-label="Matching employees">
                      {employeesLoading ? <p className="p-3 text-sm text-zinc-600">Loading employees…</p>
                        : employeesError ? <p role="alert" className="p-3 text-sm text-red-700">{employeesError}</p>
                        : matchingEmployees.length === 0 ? <p className="p-3 text-sm text-zinc-600">No active employee matches that name or code.</p>
                        : <>
                          {matchingEmployees.slice(0, 8).map((employee) => (
                            <button key={employee.id} type="button" className="block w-full border-b border-zinc-100 px-3 py-2.5 text-left text-sm hover:bg-amber-50 focus:bg-amber-50 focus:outline-none last:border-b-0" onClick={() => {
                              setSelectedEmployeeId(employee.id);
                              setEmployeeSearch(`${employee.employeeCode} — ${employee.firstName} ${employee.lastName}`);
                              setEmployeePickerOpen(false);
                              setResultMessage(null);
                            }}>
                              <span className="font-semibold text-zinc-900">{employee.firstName} {employee.lastName}</span>
                              <span className="ml-2 text-zinc-600">{employee.employeeCode}{employee.designation ? ` · ${employee.designation}` : ''}</span>
                            </button>
                          ))}
                          {matchingEmployees.length > 8 && <p className="p-2 text-center text-xs text-zinc-600">Showing 8 of {matchingEmployees.length}. Type more to narrow the list.</p>}
                        </>}
                    </div>
                  )}
                </div>
                {selectedEmployee && <p role="status" className="mt-2 text-xs font-semibold text-emerald-800">Selected: {selectedEmployee.firstName} {selectedEmployee.lastName} ({selectedEmployee.employeeCode})</p>}
                <p className="mt-2 text-[11px] text-zinc-600">
                  Daily wage workers do not need personal logins. The supervisor captures a live photo and logs the entry directly.
                </p>
              </div>
            )}

            {/* Mandatory live camera capture */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#424143] mb-2">
                Shift Photograph
              </label>

              <div
                className={`relative flex min-h-[220px] flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition ${
                  previewUrl
                    ? 'border-emerald-500 bg-emerald-50/20'
                    : 'border-zinc-300 bg-zinc-50'
                }`}
              >
                {previewUrl ? (
                  <div className="flex flex-col items-center">
                    <img
                      src={previewUrl}
                      alt="Captured attendance photo"
                      className="max-h-52 rounded-lg object-contain shadow"
                    />
                    <p className="mt-3 text-xs font-semibold text-emerald-700">Photo attached ({selectedFile?.name}).</p>
                  </div>
                ) : (
                  <>
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#BC2229]/10 text-[#BC2229] mb-3">
                      <Camera className="h-7 w-7" />
                    </div>
                    <p className="text-sm font-bold text-[#424143]">Live Photo Required</p>
                    <p className="mt-1 text-xs text-zinc-500">
                      Gallery and file uploads are disabled for attendance.
                    </p>
                  </>
                )}

                <div className="mt-5 w-full max-w-md">
                  <button
                    type="button"
                    onClick={handleOpenCamera}
                    className="flex items-center justify-center gap-2 rounded-lg bg-[#BC2229] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#A71D23]"
                  >
                    <Camera className="h-4 w-4" />
                    {previewUrl ? 'Retake with Camera' : 'Open Camera'}
                  </button>
                </div>
              </div>
            </div>

            {/* Honest Compliance Notice */}
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs text-zinc-600 space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-[#424143]">
                <Info className="h-4 w-4 text-[#F89F35]" />
                <span>How attendance is recorded</span>
              </div>
              <p>
                The server records the official time. Entries marked by a supervisor, HR manager or administrator for another employee are approved immediately. Flagged self-service entries go to Attendance review.
              </p>
              <p>
                Browser camera photos usually have no embedded EXIF time. This is why the review page may say the photo time is unavailable even when the attendance is approved.
              </p>
              <p className="text-[11px] text-zinc-500 italic">
                Photos are accessible only to authorised users. Camera capture does not perform facial recognition.
              </p>
            </div>

            {/* Primary Action Button */}
            <button
              type="submit"
              disabled={submitting || !selectedFile}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#BC2229] py-4 text-base font-bold text-white shadow-lg hover:bg-[#A71D23] transition disabled:opacity-50"
            >
              {submitting ? (
                <span>Saving attendance…</span>
              ) : (
                <>
                  <span>CONFIRM & MARK {checkType.toUpperCase()}</span>
                  <ArrowRight className="h-5 w-5" />
                </>
              )}
            </button>
          </form>
        </div>

        {/* Today's Attendance Activity */}
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#424143] mb-4 flex items-center gap-2">
            <Calendar className="h-4 w-4 text-[#BC2229]" />
            <span>Recent Attendance Entries</span>
          </h2>

          {recentRecords.length === 0 ? (
            <p className="text-xs text-zinc-500 py-4 text-center">No attendance records logged yet today.</p>
          ) : (
            <div className="divide-y divide-zinc-100">
              {recentRecords.slice(0, 5).map(({ record, employee }: any) => (
                <div key={record.id} className="py-3 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-[#424143]">
                      {employee.firstName} {employee.lastName} ({employee.employeeCode})
                    </span>
                    <div className="flex items-center gap-2 mt-0.5 text-zinc-500">
                      <span className="uppercase font-semibold text-[#BC2229]">{record.checkType}</span>
                      <span>•</span>
                      <span>{record.attendanceDate}</span>
                      <span>•</span>
                      <span>{new Date(record.serverReceivedAt).toLocaleTimeString()} UTC</span>
                    </div>
                  </div>

                  <div>
                    {record.reviewStatus === 'approved' || record.reviewStatus === 'auto_approved' ? (
                      <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                        Approved
                      </span>
                    ) : record.reviewStatus === 'flagged' ? (
                      <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                        Under Review
                      </span>
                    ) : (
                      <span className="inline-flex rounded-full bg-red-100 px-2.5 py-1 text-[11px] font-bold text-red-800">
                        Rejected
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {cameraOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true" aria-label="Take attendance photograph">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-black text-[#424143]">Take Shift Photograph</h2>
                <p className="text-xs text-zinc-500">Position the worker clearly inside the frame.</p>
              </div>
              <button type="button" onClick={closeCamera} className="rounded-full p-2 text-zinc-500 hover:bg-zinc-100" aria-label="Close camera">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="relative flex min-h-72 items-center justify-center overflow-hidden rounded-xl bg-black">
              <video ref={videoRef} autoPlay playsInline muted className="max-h-[65vh] w-full object-contain" />
              {cameraStarting && <div className="absolute text-sm font-semibold text-white">Starting camera…</div>}
            </div>
            <div className="mt-4 flex gap-2" role="group" aria-label="Camera direction"><button type="button" aria-pressed={facingMode === 'user'} onClick={() => switchCamera('user')} className={'workspace-button ' + (facingMode === 'user' ? 'primary' : '')}>Selfie / front camera</button><button type="button" aria-pressed={facingMode === 'environment'} onClick={() => switchCamera('environment')} className={'workspace-button ' + (facingMode === 'environment' ? 'primary' : '')}>Back camera</button></div>

            {cameraError && (
              <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                {cameraError}
              </div>
            )}

            <div className="mt-4">
              {!cameraError && (
                <button
                  type="button"
                  onClick={handleCapturePhoto}
                  disabled={cameraStarting}
                  className="flex items-center justify-center gap-2 rounded-lg bg-[#BC2229] px-4 py-3 font-bold text-white disabled:opacity-50"
                >
                  <Camera className="h-5 w-5" /> Capture Photo
                </button>
              )}
            </div>
            <p className="mt-3 text-[11px] text-zinc-500">
              Your browser will ask for camera permission. Live preview requires localhost or HTTPS.
            </p>
          </div>
        </div>
      )}
    </AppShell>
  );
}
