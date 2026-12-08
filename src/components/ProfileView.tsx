import React, { useEffect, useRef, useState } from 'react';
import { Camera, Eye, EyeOff, MapPin, Plus, Save, ShieldCheck, Trash2, Video } from 'lucide-react';
import { getUserNetHours, getUserSpendableUsd, summarizeDailyLedger } from '../lib/almodearFormula';
import { MediaType, UserProfile, WealthSuccessor } from '../types/almodear';
import { GuestViewOnlyCard } from './GoogleAuthModal';
import { PinLocationPicker } from './PinLocationPicker';

interface ProfileViewProps {
  currentUser: UserProfile;
  isDark?: boolean;
  isAuthenticated?: boolean;
  onRequireAuth?: (actionLabel?: string) => void;
  myListingsCount?: number;
  onUpdateUser: (user: UserProfile) => void;
  onSyncPinToMyListings?: (
    lat: number,
    lng: number,
    country: string,
    city: string,
    district: string
  ) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  currentUser,
  isDark = false,
  isAuthenticated = false,
  onRequireAuth,
  myListingsCount = 0,
  onUpdateUser,
  onSyncPinToMyListings,
}) => {
  const [name, setName] = useState(currentUser.name);
  const [nationality, setNationality] = useState(currentUser.nationality);
  const [country, setCountry] = useState(currentUser.country);
  const [city, setCity] = useState(currentUser.city);
  const [district, setDistrict] = useState(currentUser.district);
  const [lat, setLat] = useState(currentUser.lat);
  const [lng, setLng] = useState(currentUser.lng);
  const [syncListingsOnSave, setSyncListingsOnSave] = useState(false);
  const [publicContact, setPublicContact] = useState(currentUser.publicContact);
  const [socialLinks, setSocialLinks] = useState(currentUser.socialLinks);
  const [serviceSummary, setServiceSummary] = useState(currentUser.serviceSummary);
  const [adTitle, setAdTitle] = useState(currentUser.adTitle);
  const [adMediaUrl, setAdMediaUrl] = useState(currentUser.adMediaUrl);
  const [adMediaType, setAdMediaType] = useState<MediaType>(currentUser.adMediaType);
  const [absentMonthsLimit, setAbsentMonthsLimit] = useState(currentUser.absentMonthsLimit);

  useEffect(() => {
    setLat(currentUser.lat);
    setLng(currentUser.lng);
    setCountry(currentUser.country);
    setCity(currentUser.city);
    setDistrict(currentUser.district);
  }, [currentUser.lat, currentUser.lng, currentUser.country, currentUser.city, currentUser.district]);

  const [successorInput, setSuccessorInput] = useState('');
  const [successorName, setSuccessorName] = useState('');
  const [successorShare, setSuccessorShare] = useState(100);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStatus, setCameraStatus] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const spendableUsd = getUserSpendableUsd(currentUser);
  const netHours = getUserNetHours(currentUser);
  const dailySummary = summarizeDailyLedger(currentUser.dailyLedger);

  const startLiveCamera = async () => {
    setCameraStatus('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 60);
    } catch {
      setCameraStatus('Live camera access was denied or unavailable. Only live camera captures are permitted for the verified Picture History Log.');
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const captureLivePhoto = () => {
    const video = videoRef.current;
    if (!video) return;
    const rawW = video.videoWidth || 320;
    const rawH = video.videoHeight || 240;
    const scale = Math.min(1, 420 / Math.max(rawW, rawH));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(160, Math.round(rawW * scale));
    canvas.height = Math.max(120, Math.round(rawH * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
    const entry = {
      id: `ph-${Date.now()}`,
      dataUrl,
      capturedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      note: 'Live Camera Identity Snapshot',
      source: 'live_camera' as const,
    };
    onUpdateUser({
      ...currentUser,
      photoHistory: [entry, ...currentUser.photoHistory],
    });
    stopCamera();
    setCameraStatus('Live camera snapshot saved to your immutable Picture History Log.');
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCountry = country.trim();
    const cleanCity = city.trim();
    const cleanDistrict = district.trim();
    onUpdateUser({
      ...currentUser,
      name: name.trim() || currentUser.name,
      nationality: nationality.trim(),
      country: cleanCountry,
      city: cleanCity,
      district: cleanDistrict,
      lat,
      lng,
      publicContact: publicContact.trim(),
      socialLinks: socialLinks.trim(),
      serviceSummary: serviceSummary.trim(),
      adTitle: adTitle.trim(),
      adMediaUrl: adMediaUrl.trim(),
      adMediaType,
      absentMonthsLimit: Math.min(24, Math.max(1, Number(absentMonthsLimit))),
    });
    if (syncListingsOnSave && onSyncPinToMyListings) {
      onSyncPinToMyListings(lat, lng, cleanCountry, cleanCity, cleanDistrict);
    }
    setSavedNotice(
      syncListingsOnSave
        ? 'Profile, Map Pin, and all of your Supply/Demand pins updated.'
        : 'Profile, Map Pin, Map Ad, and Wealth Succession settings saved.'
    );
  };

  const handleAddSuccessor = () => {
    if (!successorInput.trim()) return;
    const next: WealthSuccessor = {
      id: `ws-${Date.now()}`,
      almUidOrEmail: successorInput.trim(),
      name: successorName.trim() || successorInput.trim(),
      sharePercent: Math.min(100, Math.max(1, Number(successorShare))),
    };
    onUpdateUser({
      ...currentUser,
      wealthSuccessors: [...currentUser.wealthSuccessors, next],
    });
    setSuccessorInput('');
    setSuccessorName('');
  };

  if (!isAuthenticated) {
    return (
      <GuestViewOnlyCard
        title="Sign in with Google to Access Your Profile"
        description="Managing your profile, pinning your personal location, capturing live camera identity snapshots, and configuring wealth successors require signing in with Google."
        onSignInClick={() => onRequireAuth?.('access and edit your Profile & Map Pin')}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#C5A45E]/30 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Profile, Live Photo Log & Wealth Successors
          </h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-300 font-mono-num">
            {currentUser.almUid} · {currentUser.isVerified ? 'Verified Member' : 'Pending Verification'}
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            onUpdateUser({ ...currentUser, videoCallRequested: !currentUser.videoCallRequested })
          }
          className="px-4 py-2 rounded-lg border border-[#9E7B32] text-[#8A6924] dark:text-[#E7C87E] text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Video className="w-4 h-4" />
          {currentUser.videoCallRequested
            ? 'Admin Video Call Requested'
            : 'Request Live Admin Video Call'}
        </button>
      </div>

      {/* Earned Hours & USD Value Wallet */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] p-4 space-y-1">
          <div className="text-xs text-neutral-600 dark:text-neutral-300">Net Earned Hours</div>
          <div className="text-2xl font-semibold tabular-nums">{netHours} hrs</div>
          <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
            Served {currentUser.hoursServed}h · Received {currentUser.hoursReceived}h
          </div>
        </div>
        <div className="rounded-2xl border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] p-4 space-y-1">
          <div className="text-xs text-neutral-600 dark:text-neutral-300">Spendable Hours USD Value</div>
          <div className="text-2xl font-semibold tabular-nums text-[#8A6924] dark:text-[#E7C87E]">
            ${spendableUsd.toLocaleString()} USD
          </div>
          <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
            Earned ${currentUser.earnedUsdBalance.toLocaleString()} · Spent ${currentUser.spentUsdBalance.toLocaleString()}
          </div>
        </div>
        <div className="rounded-2xl border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] p-4 space-y-1">
          <div className="text-xs text-neutral-600 dark:text-neutral-300">Locked Daily Ledger Days</div>
          <div className="text-2xl font-semibold tabular-nums">{dailySummary.length} days</div>
          <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
            Historical rates locked per day &amp; service
          </div>
        </div>
      </div>

      {/* Live Camera Only & Picture History Log (With Public Visibility Control) */}
      <div className="rounded-2xl border border-[#C5A45E]/40 bg-[#FAF6EC] dark:bg-[#2A261E] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold inline-flex items-center gap-2">
              <Camera className="w-4 h-4 text-[#9E7B32]" /> Live Camera Identity &amp; Picture History Log
            </h2>
            <p className="text-xs text-neutral-600 dark:text-neutral-300">
              Only live camera captures are saved into this immutable inspection log. You may hide it from public while keeping Admin &amp; investigation video verification access active.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onUpdateUser({
                  ...currentUser,
                  hidePhotoLogFromPublic: !currentUser.hidePhotoLogFromPublic,
                })
              }
              className="px-3 py-2 rounded-lg border border-[#C5A45E]/50 bg-white dark:bg-[#1B1B1B] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              {currentUser.hidePhotoLogFromPublic ? (
                <>
                  <EyeOff className="w-3.5 h-3.5 text-[#9E7B32]" /> Hidden from Public (Admin Only)
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5 text-[#9E7B32]" /> Visible to Public &amp; Admin
                </>
              )}
            </button>

            {!cameraActive ? (
              <button
                type="button"
                onClick={startLiveCamera}
                className="px-4 py-2 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Camera className="w-3.5 h-3.5" /> Open Live Camera
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={captureLivePhoto}
                  className="px-4 py-2 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold"
                >
                  Capture Live Snapshot
                </button>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="px-3 py-2 rounded-lg border border-neutral-400 text-xs font-medium"
                >
                  Close Camera
                </button>
              </>
            )}
          </div>
        </div>

        <div className="p-2.5 rounded-xl border border-[#C5A45E]/35 bg-white/80 dark:bg-[#1B1B1B]/80 text-[11px] flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#9E7B32] shrink-0" />
          <span>
            {currentUser.hidePhotoLogFromPublic
              ? 'Public privacy active: Only Platform Admins can inspect your Picture History Log or initiate a live Video Verification Call during an investigation.'
              : 'Public view enabled: Members and Admins can view your Picture History Log.'}
          </span>
        </div>

        {cameraActive && (
          <div className="rounded-xl overflow-hidden border border-[#C5A45E]/50 bg-black max-w-sm">
            <video ref={videoRef} autoPlay playsInline muted className="w-full h-56 object-cover" />
          </div>
        )}

        {cameraStatus && (
          <div className="text-xs font-medium text-[#8A6924] dark:text-[#E7C87E]">{cameraStatus}</div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
          {currentUser.photoHistory.map((ph) => (
            <div
              key={ph.id}
              className="rounded-xl border border-[#C5A45E]/35 bg-white dark:bg-[#1B1B1B] p-2 space-y-1"
            >
              {ph.dataUrl ? (
                <img src={ph.dataUrl} alt={ph.note} className="w-full h-24 object-cover rounded-lg" />
              ) : (
                <div className="w-full h-24 rounded-lg bg-[#EFE6CE] dark:bg-[#352F23] flex items-center justify-center text-[11px] font-medium">
                  Live Camera Log
                </div>
              )}
              <div className="text-[11px] font-medium truncate">{ph.note}</div>
              <div className="text-[10px] font-mono-num text-neutral-500">{ph.capturedAt}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Basic Info, Nationality, Location, Contact & Editable Map Ad */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-2xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] p-5 space-y-4"
      >
        <h2 className="text-base font-semibold">Identity, Nationality, Service Profile & Map Ad</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium">Full Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">Nationality</label>
            <input
              type="text"
              value={nationality}
              onChange={(e) => setNationality(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">Country</label>
            <input
              type="text"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-xs font-medium">City</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full h-10 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">District</label>
              <input
                type="text"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full h-10 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium">Public Contact Info</label>
            <input
              type="text"
              value={publicContact}
              onChange={(e) => setPublicContact(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">Social Link</label>
            <input
              type="text"
              value={socialLinks}
              onChange={(e) => setSocialLinks(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium">Service Profile Summary</label>
          <textarea
            rows={2}
            value={serviceSummary}
            onChange={(e) => setServiceSummary(e.target.value)}
            className="w-full p-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium">Map Pin Ad Title</label>
            <input
              type="text"
              value={adTitle}
              onChange={(e) => setAdTitle(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">Ad Picture / Video Link</label>
            <input
              type="url"
              value={adMediaUrl}
              onChange={(e) => setAdMediaUrl(e.target.value)}
              placeholder="https://..."
              className="w-full h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">Ad Media Type</label>
            <select
              value={adMediaType}
              onChange={(e) => setAdMediaType(e.target.value as MediaType)}
              className="w-full h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm"
            >
              <option value="none">Text Card Only</option>
              <option value="image">Picture Link</option>
              <option value="video">Video Link</option>
            </select>
          </div>
        </div>

        <div className="space-y-1 max-w-xs">
          <label className="text-xs font-medium">
            Absence Period Before Wealth Transfer (1–24 Months)
          </label>
          <input
            type="number"
            min={1}
            max={24}
            value={absentMonthsLimit}
            onChange={(e) => setAbsentMonthsLimit(Number(e.target.value))}
            className="w-full h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-sm font-mono-num"
          />
        </div>

        {/* Interactive Profile Map Pin Picker */}
        <PinLocationPicker
          lat={lat}
          lng={lng}
          onChange={(nextLat, nextLng) => {
            setLat(nextLat);
            setLng(nextLng);
          }}
          isDark={isDark}
          label="My Profile Map Pin & Coordinates"
          helperText="Click on the map, drag the marker, or use GPS to set your profile pin. Saving updates your map marker immediately."
        />

        {onSyncPinToMyListings && (
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-[#C5A45E]/35 bg-[#FAF6EC]/70 dark:bg-[#2A261E]/70">
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={syncListingsOnSave}
                onChange={(e) => setSyncListingsOnSave(e.target.checked)}
                className="accent-[#9E7B32] w-4 h-4"
              />
              <span>
                Also update map pin &amp; location across all my Supply/Demand listings ({myListingsCount}) when saving
              </span>
            </label>
            <button
              type="button"
              disabled={myListingsCount === 0}
              onClick={() => {
                onUpdateUser({
                  ...currentUser,
                  country: country.trim(),
                  city: city.trim(),
                  district: district.trim(),
                  lat,
                  lng,
                });
                onSyncPinToMyListings(lat, lng, country.trim(), city.trim(), district.trim());
                setSavedNotice(`Applied pin (${lat.toFixed(4)}, ${lng.toFixed(4)}) to your ${myListingsCount} listings.`);
              }}
              className="px-3 py-1.5 rounded-lg border border-[#9E7B32] text-[#8A6924] dark:text-[#E7C87E] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#9E7B32] hover:text-white transition-colors disabled:opacity-45"
            >
              <MapPin className="w-3.5 h-3.5" />
              Apply Pin to My Services Now
            </button>
          </div>
        )}

        {savedNotice && (
          <div className="p-3 rounded-lg bg-[#FAF6EC] dark:bg-[#2A261E] border border-[#C5A45E]/40 text-xs font-medium">
            {savedNotice}
          </div>
        )}

        <button
          type="submit"
          className="px-5 py-2.5 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#846526]"
        >
          <Save className="w-4 h-4" /> Save Profile, Pin &amp; Map Ad
        </button>
      </form>

      {/* Wealth Successors */}
      <div className="rounded-2xl border border-[#C5A45E]/40 bg-white dark:bg-[#232323] p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold">Wealth Successors (1–24 Months Absence)</h2>
          <p className="text-xs text-neutral-600 dark:text-neutral-300">
            Assign one or multiple successors to inherit your Almodear time wealth if absent for{' '}
            <strong>{absentMonthsLimit} months</strong>.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input
            type="text"
            value={successorInput}
            onChange={(e) => setSuccessorInput(e.target.value)}
            placeholder="ALM-UID or Email"
            className="h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs font-mono-num"
          />
          <input
            type="text"
            value={successorName}
            onChange={(e) => setSuccessorName(e.target.value)}
            placeholder="Successor Name"
            className="h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs"
          />
          <input
            type="number"
            min={1}
            max={100}
            value={successorShare}
            onChange={(e) => setSuccessorShare(Number(e.target.value))}
            placeholder="Share %"
            className="h-10 px-3 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#1B1B1B] text-xs font-mono-num"
          />
          <button
            type="button"
            onClick={handleAddSuccessor}
            className="h-10 px-4 rounded-lg bg-[#9E7B32] text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
          >
            <Plus className="w-4 h-4" /> Add Successor
          </button>
        </div>

        <div className="space-y-2">
          {currentUser.wealthSuccessors.map((ws) => (
            <div
              key={ws.id}
              className="p-3 rounded-xl border border-[#C5A45E]/30 bg-[#FAF6EC]/60 dark:bg-[#2A261E]/60 flex items-center justify-between text-xs"
            >
              <span>
                <strong>{ws.name}</strong> ({ws.almUidOrEmail}) — <strong>{ws.sharePercent}%</strong>{' '}
                after {absentMonthsLimit} months
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateUser({
                    ...currentUser,
                    wealthSuccessors: currentUser.wealthSuccessors.filter((x) => x.id !== ws.id),
                  })
                }
                className="text-red-600 dark:text-red-400 hover:underline inline-flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" /> Remove
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
