"use client";

import { useLang } from "@/lib/lang";
import { translateError } from "@/lib/i18n-errors";
import { EVENT_LABELS, SLOT_LABELS } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { ImagePlus, Pencil, Plus, Save, Trash2, X } from "lucide-react";
import { HallBookingSettings, HallFactsForm, HallSettings, VenueRules, VenueRuleSettings } from "@/components/BookingSettings";
import { HALL_OPTIONAL_FIELDS, HALL_REQUIRED_FIELDS, HallNumbers } from "@/lib/hall-fields";
import { asList, formatBdt } from "@/lib/phone";

interface VenueProfile extends VenueRuleSettings {
  name: string;
  nameBn: string | null;
  announcement: string | null;
  area: string;
  city: string;
  address: string;
  phone: string;
  whatsapp: string | null;
  coverImageUrl: string | null;
  galleryJson: unknown;
  priceVisibility: string;
  vatPercent: number;
  defaultSecurityDeposit: number;
  operatingHours: string;
  specialDatesJson: unknown;
}

interface HallItem extends HallNumbers, HallSettings {
  nameBn: string | null;
  facilitiesJson: unknown;
  imagesJson: unknown;
  isPublic: boolean;
}

interface PackageItem {
  id: string;
  name: string;
  nameBn: string | null;
  eventType: string;
  slotType: string;
  price: number;
  inclusionsJson: unknown;
  hall?: { name: string } | null;
}

const EMPTY_HALL: Record<string, string> = { name: "", imageUrl: "" };
const EMPTY_PACKAGE = {
  name: "",
  nameBn: "",
  eventType: "WEDDING",
  slotType: "NIGHT",
  price: "",
  inclusions: "",
};

async function uploadImageFile(file: File): Promise<string> {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch("/api/dashboard/upload", {
    method: "POST",
    body: fd,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Image upload failed.");
  }
  return String(data.url);
}

export default function DashboardHallsPage() {
  const { L, lang, tr } = useLang();
  const [venue, setVenue] = useState<VenueProfile | null>(null);
  const [halls, setHalls] = useState<HallItem[]>([]);
  const [packages, setPackages] = useState<PackageItem[]>([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [newLognoDate, setNewLognoDate] = useState("");

  const [hallForm, setHallForm] = useState(EMPTY_HALL);
  const [editingHallId, setEditingHallId] = useState<string | null>(null);
  const [newPkg, setNewPkg] = useState(EMPTY_PACKAGE);
  const [editingPkg, setEditingPkg] = useState<PackageItem | null>(null);

  async function loadAll() {
    const [vRes, hRes, pRes] = await Promise.all([
      fetch("/api/dashboard/venue"),
      fetch("/api/dashboard/halls"),
      fetch("/api/dashboard/packages"),
    ]);
    const vData = await vRes.json();
    const hData = await hRes.json();
    const pData = await pRes.json();
    setVenue(vData.venue);
    setHalls(hData.halls || []);
    setPackages(pData.packages || []);
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function saveVenue(e: React.FormEvent) {
    e.preventDefault();
    if (!venue) return;
    setErr("");
    // The rules have their own form; sending the copy loaded here could undo what was saved there.
    const { refundPolicyJson, instalmentPlanJson, pricesIncludeVat, quoteValidDays, ...profile } = venue;
    const res = await fetch("/api/dashboard/venue", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(profile),
    });
    if (!res.ok) {
      const data = await res.json();
      setErr(data.error || L("Could not save venue settings.", "ভেন্যু সেটিংস রাখা গেল না।"));
      return;
    }
    setMsg(L("Venue profile, photos & pricing visibility saved.", "ভেন্যুর তথ্য, ছবি ও দাম দেখানোর নিয়ম রাখা হয়েছে।"));
  }

  async function handleCoverUpload(file: File) {
    if (!venue) return;
    setErr("");
    setMsg("");
    setUploadingKey("cover");
    try {
      const url = await uploadImageFile(file);
      const updated = { ...venue, coverImageUrl: url };
      setVenue(updated);
      await fetch("/api/dashboard/venue", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ coverImageUrl: url }),
      });
      setMsg(L("Cover image uploaded and saved.", "কভার ছবি আপলোড ও সংরক্ষণ হয়েছে।"));
    } catch (e) {
      setErr(e instanceof Error ? e.message : L("Upload failed.", "আপলোড হয়নি।"));
    } finally {
      setUploadingKey(null);
    }
  }

  async function handleGalleryUpload(file: File) {
    if (!venue) return;
    setErr("");
    setMsg("");
    setUploadingKey("gallery");
    try {
      const url = await uploadImageFile(file);
      const current = asList<string>(venue.galleryJson);
      const nextJson = [...current, url];
      setVenue({ ...venue, galleryJson: nextJson });
      await fetch("/api/dashboard/venue", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ galleryJson: nextJson }),
      });
      setMsg(L("Photo added to venue gallery.", "গ্যালারিতে ছবি যোগ হয়েছে।"));
    } catch (e) {
      setErr(e instanceof Error ? e.message : L("Upload failed.", "আপলোড হয়নি।"));
    } finally {
      setUploadingKey(null);
    }
  }

  async function removeGalleryPhoto(index: number) {
    if (!venue) return;
    const current = asList<string>(venue.galleryJson);
    const nextJson = current.filter((_, i) => i !== index);
    setVenue({ ...venue, galleryJson: nextJson });
    await fetch("/api/dashboard/venue", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ galleryJson: nextJson }),
    });
    setMsg(L("Gallery photo removed.", "ছবিটি সরানো হয়েছে।"));
  }

  async function handleHallPhotoUpload(hall: HallItem, file: File) {
    setErr("");
    setMsg("");
    setUploadingKey(`hall-${hall.id}`);
    try {
      const url = await uploadImageFile(file);
      const existingImages = asList<string>(hall.imagesJson);
      const nextImages = [...existingImages, url];
      const res = await fetch("/api/dashboard/halls", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: hall.id, images: nextImages }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || L("Could not update hall images.", "হলের ছবি বদলানো গেল না।"));
      }
      setMsg(L(`Uploaded photo to ${hall.name}.`, `${hall.name}-এ ছবি আপলোড হয়েছে।`));
      loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : L("Upload failed.", "আপলোড হয়নি।"));
    } finally {
      setUploadingKey(null);
    }
  }

  async function removeHallPhoto(hall: HallItem, index: number) {
    const existingImages = asList<string>(hall.imagesJson);
    const nextImages = existingImages.filter((_, i) => i !== index);
    await fetch("/api/dashboard/halls", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: hall.id, images: nextImages }),
    });
    setMsg(L(`Removed photo from ${hall.name}.`, `${hall.name} থেকে ছবি সরানো হয়েছে।`));
    loadAll();
  }

  async function handleNewHallPhotoUpload(file: File) {
    setErr("");
    setUploadingKey("new-hall");
    try {
      const url = await uploadImageFile(file);
      setHallForm((prev) => ({ ...prev, imageUrl: url }));
      setMsg(L("Photo uploaded for the new hall. Click Add Hall to save.", "নতুন হলের ছবি আপলোড হয়েছে। রাখতে 'হল যোগ' চাপুন।"));
    } catch (e) {
      setErr(e instanceof Error ? e.message : L("Upload failed.", "আপলোড হয়নি।"));
    } finally {
      setUploadingKey(null);
    }
  }

  async function addLognoDate() {
    if (!venue || !newLognoDate) return;
    const map = { ...((venue.specialDatesJson ?? {}) as Record<string, string>) };
    map[newLognoDate] = "LOGNO";
    const updatedJson = map;
    setVenue({ ...venue, specialDatesJson: updatedJson });
    await fetch("/api/dashboard/venue", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ specialDatesJson: updatedJson }),
    });
    setNewLognoDate("");
    setMsg(L(`Marked ${newLognoDate} as a Logno surcharge date.`, `${newLognoDate} লগ্ন তারিখ হিসেবে রাখা হয়েছে।`));
  }

  function editHall(hall: HallItem) {
    const numbers = [...HALL_REQUIRED_FIELDS, ...HALL_OPTIONAL_FIELDS].map(({ key }) => [
      key,
      String(hall[key]),
    ]);
    setHallForm({ ...EMPTY_HALL, name: hall.name, ...Object.fromEntries(numbers) });
    setEditingHallId(hall.id);
  }

  function resetHallForm() {
    setHallForm(EMPTY_HALL);
    setEditingHallId(null);
  }

  async function saveHall(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    const res = await fetch("/api/dashboard/halls", {
      method: editingHallId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(editingHallId ? { ...hallForm, id: editingHallId } : hallForm),
    });
    if (!res.ok) {
      const data = await res.json();
      setErr(data.error || L("Could not save the hall.", "হলটি রাখা গেল না।"));
      return;
    }
    setMsg(editingHallId ? L("Hall updated.", "হল হালনাগাদ হয়েছে।") : L("New hall added.", "নতুন হল যোগ হয়েছে।"));
    resetHallForm();
    loadAll();
  }

  function editPackage(p: PackageItem) {
    const inclusions = asList<string>(p.inclusionsJson).join(", ");
    setNewPkg({ name: p.name, nameBn: p.nameBn ?? "", eventType: p.eventType, slotType: p.slotType, price: String(p.price), inclusions });
    setEditingPkg(p);
  }

  function resetPackageForm() {
    setNewPkg(EMPTY_PACKAGE);
    setEditingPkg(null);
  }

  async function savePackage(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    // Untouched inclusions are not sent, so an item with a comma in it is not split in two.
    const same = editingPkg && newPkg.inclusions === asList<string>(editingPkg.inclusionsJson).join(", ");
    const res = await fetch("/api/dashboard/packages", {
      method: editingPkg ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(editingPkg ? { ...newPkg, id: editingPkg.id, inclusions: same ? undefined : newPkg.inclusions } : newPkg),
    });
    if (!res.ok) {
      const data = await res.json();
      setErr(data.error || L("Could not save the package.", "প্যাকেজটি রাখা গেল না।"));
      return;
    }
    setMsg(editingPkg ? L("Package updated.", "প্যাকেজ হালনাগাদ হয়েছে।") : L("Event package created.", "প্যাকেজ তৈরি হয়েছে।"));
    resetPackageForm();
    loadAll();
  }

  async function deletePackage(id: string) {
    await fetch(`/api/dashboard/packages?id=${id}`, { method: "DELETE" });
    if (editingPkg?.id === id) resetPackageForm();
    loadAll();
  }

  if (!venue) return <div className="p-8 text-sm text-slate-500">{L("Loading settings...", "সেটিংস লোড হচ্ছে...")}</div>;

  const specialMap = { ...((venue.specialDatesJson ?? {}) as Record<string, string>) };
  const gallery = asList<string>(venue.galleryJson);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{L("Halls, Pricing & Venue Settings", "হল, দাম ও ভেন্যু সেটিংস")}</h1>
        <p className="text-sm text-slate-600">
          {L("Upload venue cover & hall photos, configure price visibility, VAT, security deposits, Logno dates, halls, and packages.", "ভেন্যু ও হলের ছবি দিন; দাম দেখানো, ভ্যাট, জামানত, লগ্ন তারিখ, হল ও প্যাকেজ ঠিক করুন।")}
        </p>
      </div>

      {err && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-medium text-rose-700">
          {translateError(err, lang)}
</div>
      )}
      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-800">
          {msg}
        </div>
      )}

      {/* Venue Profile & Pricing Rules */}
      <form
        onSubmit={saveVenue}
        className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 className="text-lg font-bold text-slate-900">{L("Venue Profile & Pricing Rules", "ভেন্যুর তথ্য ও দামের নিয়ম")}</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-xs font-medium text-slate-700">
            {L("Venue Name (English)", "ভেন্যুর নাম (ইংরেজি)")}
            <input
              value={venue.name}
              onChange={(e) => setVenue({ ...venue, name: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </label>
          <label className="text-xs font-medium text-slate-700">
            ভেন্যুর নাম (বাংলা)
            <input
              value={venue.nameBn || ""}
              onChange={(e) => setVenue({ ...venue, nameBn: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-bn text-sm"
            />
          </label>
          <label className="text-xs font-medium text-slate-700">
            {L("Public Price Visibility", "পাবলিক পেজে দাম দেখানো")}
            <select
              value={venue.priceVisibility}
              onChange={(e) => setVenue({ ...venue, priceVisibility: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="EXACT">{L("Show Exact Prices", "সঠিক দাম দেখান")}</option>
              <option value="STARTING_FROM">{L("Show Starting Price Only", "শুধু শুরুর দাম দেখান")}</option>
              <option value="QUOTE_ON_REQUEST">{L("Quote on Request", "চাইলে কোটেশন")}</option>
            </select>
          </label>
          <label className="text-xs font-medium text-slate-700">
            {L("Default Security Deposit (BDT)", "সাধারণ জামানত (টাকা)")}
            <input
              type="number"
              value={venue.defaultSecurityDeposit}
              onChange={(e) =>
                setVenue({ ...venue, defaultSecurityDeposit: Number(e.target.value) })
              }
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </label>
          <label className="text-xs font-medium text-slate-700">
            {L("VAT (%)", "ভ্যাট (%)")}
            <input
              type="number"
              step="0.5"
              value={venue.vatPercent}
              onChange={(e) => setVenue({ ...venue, vatPercent: Number(e.target.value) })}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </label>
          <label className="text-xs font-medium text-slate-700">
            {L("Operating Hours", "খোলা থাকার সময়")}
            <input
              value={venue.operatingHours}
              onChange={(e) => setVenue({ ...venue, operatingHours: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </label>
        </div>

        <label className="block text-xs font-medium text-slate-700">
          {L("Announcement on your public page (offer, closed dates). Leave empty to remove it.", "পাবলিক পেজের ঘোষণা (অফার, বন্ধের তারিখ)। সরাতে খালি রাখুন।")}
          <textarea
            rows={2}
            maxLength={500}
            value={venue.announcement ?? ""}
            onChange={(e) => setVenue({ ...venue, announcement: e.target.value })}
            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
        </label>

        {/* Cover Image Upload */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-slate-800">{L("Venue Cover Image", "ভেন্যুর কভার ছবি")}</div>
              <div className="text-[11px] text-slate-500">
                {L("Displayed on search cards and your public microsite hero banner. (JPG, PNG, WEBP up to 4 MB)", "সার্চ কার্ড ও পাবলিক পেজের ওপরে দেখায়। (JPG, PNG, WEBP, সর্বোচ্চ 4 MB)")}
              </div>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-brand-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-800">
              <ImagePlus className="h-3.5 w-3.5" />
              {uploadingKey === "cover" ? L("Uploading...", "আপলোড হচ্ছে...") : L("Upload Cover", "কভার আপলোড")}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
                className="hidden"
                disabled={uploadingKey === "cover"}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleCoverUpload(file);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {venue.coverImageUrl && (
              <img
                src={venue.coverImageUrl}
                alt={L("Venue cover preview", "কভার ছবির নমুনা")}
                className="h-24 w-44 rounded-xl border border-slate-200 object-cover"
              />
            )}
            <input
              placeholder={L("Or paste cover image URL (https://...)", "বা কভার ছবির লিংক দিন (https://...)")}
              value={venue.coverImageUrl || ""}
              onChange={(e) => setVenue({ ...venue, coverImageUrl: e.target.value })}
              className="flex-1 min-w-[240px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
            />
          </div>
        </div>

        {/* Venue Gallery Upload */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-slate-800">
                {L("Venue Photo Gallery (", "ভেন্যুর ছবির গ্যালারি (")}{gallery.length})
              </div>
              <div className="text-[11px] text-slate-500">
                {L("Upload real event & hall photographs shown in your microsite gallery.", "অনুষ্ঠান ও হলের আসল ছবি দিন, পাবলিক পেজে দেখাবে।")}
              </div>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800">
              <ImagePlus className="h-3.5 w-3.5" />
              {uploadingKey === "gallery" ? L("Uploading...", "আপলোড হচ্ছে...") : L("Add Gallery Photo", "গ্যালারিতে ছবি দিন")}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
                className="hidden"
                disabled={uploadingKey === "gallery"}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleGalleryUpload(file);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
          {gallery.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5">
              {gallery.map((img, i) => (
                <div key={`${img.slice(0, 24)}-${i}`} className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <img src={img} alt={`Gallery ${i + 1}`} className="h-24 w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => removeGalleryPhoto(i)}
                    className="absolute right-1.5 top-1.5 rounded-full bg-rose-600 p-1 text-white shadow hover:bg-rose-700"
                    title={L("Remove photo", "ছবি সরান")}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">{L("No gallery photos uploaded yet.", "এখনো কোনো ছবি নেই।")}</p>
          )}
        </div>

        {/* Logno Dates */}
        <div className="rounded-xl bg-slate-50 p-4">
          <div className="text-xs font-bold text-slate-800">{L("Logno / Peak Special Dates", "লগ্ন / পিক বিশেষ তারিখ")}</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {Object.entries(specialMap).map(([dt, tag]) => (
              <span
                key={dt}
                className="rounded-full bg-gold-100 px-3 py-1 text-xs font-semibold text-gold-700"
              >
                {dt} · {tag}
              </span>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <input
              type="date"
              value={newLognoDate}
              onChange={(e) => setNewLognoDate(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm"
            />
            <button
              type="button"
              onClick={addLognoDate}
              className="rounded-xl bg-gold-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-gold-700"
            >
              {L("Mark as Logno Date", "লগ্ন তারিখ করুন")}
            </button>
          </div>
        </div>

        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-800"
        >
          <Save className="h-4 w-4" /> {L("Save Venue Settings", "ভেন্যু সেটিংস রাখুন")}
        </button>
      </form>

      <VenueRules venue={venue} />

      {/* Halls List + Photo Uploads + Add */}
      <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">{L("Convention Halls (", "কনভেনশন হল (")}{halls.length})</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {halls.map((h) => {
            const imgs = asList<string>(h.imagesJson);
            return (
              <div key={h.id} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900">{h.name}</div>
                    <div className="mt-0.5 text-xs text-slate-600">
                      {L("Dining:", "ডাইনিং:")} {h.capacityDining} {L("· Waiting:", "· ওয়েটিং:")} {h.capacityWaiting} {L("· Seminar:", "· সেমিনার:")}{" "}
                      {h.capacitySeminar}
                    </div>
                  </div>
                  <label className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-semibold text-brand-700 ring-1 ring-slate-200 hover:bg-brand-50">
                    <ImagePlus className="h-3.5 w-3.5" />
                    {uploadingKey === `hall-${h.id}` ? L("Uploading...", "আপলোড হচ্ছে...") : L("Upload Photo", "ছবি আপলোড")}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
                      className="hidden"
                      disabled={uploadingKey === `hall-${h.id}`}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleHallPhotoUpload(h, file);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>

                {imgs.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {imgs.map((img, i) => (
                      <div key={`${h.id}-${i}`} className="relative overflow-hidden rounded-lg border border-slate-200 bg-white">
                        <img src={img} alt={`${h.name} ${i + 1}`} className="h-16 w-24 object-cover" />
                        <button
                          type="button"
                          onClick={() => removeHallPhoto(h, i)}
                          className="absolute right-1 top-1 rounded-full bg-rose-600 p-0.5 text-white hover:bg-rose-700"
                          title={L("Remove hall photo", "হলের ছবি সরান")}
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-3 text-xs font-semibold text-brand-800">
                  <span>{L("Day:", "দিন:")} {formatBdt(h.basePriceDay)}</span>
                  <span>{L("Night:", "রাত:")} {formatBdt(h.basePriceNight)}</span>
                  <span>{L("Full:", "সারাদিন:")} {formatBdt(h.basePriceFullDay)}</span>
                  <button
                    type="button"
                    onClick={() => editHall(h)}
                    aria-label={`Edit ${h.name}`}
                    className="ml-auto inline-flex items-center gap-1 text-slate-600 hover:text-brand-700"
                  >
                    <Pencil className="h-3 w-3" /> {L("Edit", "সম্পাদনা")}
                  </button>
                </div>
                <HallBookingSettings hall={h} />
                <HallFactsForm hall={h} />
              </div>
            );
          })}
        </div>

        <form onSubmit={saveHall} className="grid gap-2.5 border-t border-slate-100 pt-4 sm:grid-cols-4">
          <label className="text-xs font-medium text-slate-700 sm:col-span-4">
            {editingHallId ? L("Hall name", "হলের নাম") : L("New hall name", "নতুন হলের নাম")}
            <input
              required
              value={hallForm.name}
              onChange={(e) => setHallForm({ ...hallForm, name: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </label>
          {HALL_REQUIRED_FIELDS.map(({ key, label, labelBn }) => (
            <label key={key} className="text-xs font-medium text-slate-700">
              {L(label, labelBn)}
              <input
                required
                type="number"
                min={1}
                value={hallForm[key] ?? ""}
                onChange={(e) => setHallForm({ ...hallForm, [key]: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </label>
          ))}
          <p className="text-xs text-slate-500 sm:col-span-4">
            {L("Optional. Anything left blank is saved as 0 and not charged.", "ঐচ্ছিক। খালি রাখলে 0 ধরা হবে, টাকা নেওয়া হবে না।")}
          </p>
          {HALL_OPTIONAL_FIELDS.map(({ key, label, labelBn }) => (
            <label key={key} className="text-xs font-medium text-slate-700">
              {L(label, labelBn)}
              <input
                type="number"
                min={0}
                step={key.endsWith("Percent") ? "any" : 1}
                value={hallForm[key] ?? ""}
                onChange={(e) => setHallForm({ ...hallForm, [key]: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </label>
          ))}
          {!editingHallId && (
            <div className="flex flex-wrap items-center gap-2 sm:col-span-4">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                <ImagePlus className="h-3.5 w-3.5 text-brand-700" />
                {uploadingKey === "new-hall"
                  ? L("Uploading...", "আপলোড হচ্ছে...")
                  : hallForm.imageUrl
                    ? L("Photo Attached (Change)", "ছবি দেওয়া আছে (বদলান)")
                    : L("Attach Hall Photo (Optional)", "হলের ছবি দিন (ঐচ্ছিক)")}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
                  className="hidden"
                  disabled={uploadingKey === "new-hall"}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleNewHallPhotoUpload(file);
                    e.target.value = "";
                  }}
                />
              </label>
              {hallForm.imageUrl && (
                <img
                  src={hallForm.imageUrl}
                  alt={L("New hall preview", "নতুন হলের ছবি")}
                  className="h-10 w-16 rounded-lg border border-slate-200 object-cover"
                />
              )}
            </div>
          )}
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800 sm:col-span-4"
          >
            {editingHallId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {editingHallId ? L("Save Hall", "হল রাখুন") : L("Add Hall", "হল যোগ করুন")}
          </button>
          {editingHallId && (
            <button
              type="button"
              onClick={resetHallForm}
              className="text-sm font-semibold text-slate-600 hover:text-slate-900 sm:col-span-4"
            >
              {L("Cancel editing", "সম্পাদনা বাতিল")}
            </button>
          )}
        </form>
      </div>

      {/* Packages */}
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">{L("Event Packages (", "ইভেন্ট প্যাকেজ (")}{packages.length})</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {packages.map((p) => (
            <div
              key={p.id}
              className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm"
            >
              <div>
                <div className="font-bold text-slate-900">{p.name}</div>
                <div className="text-xs text-slate-500">
                  {tr(EVENT_LABELS, p.eventType)} · {tr(SLOT_LABELS, p.slotType)} · <strong>{formatBdt(p.price)}</strong>
                </div>
              </div>
              <div className="flex shrink-0 gap-3">
                <button type="button" onClick={() => editPackage(p)} aria-label={L("Edit package", "প্যাকেজ বদলান")} className="text-slate-500 hover:text-slate-800">
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => deletePackage(p.id)}
                  aria-label={L("Delete package", "প্যাকেজ মুছুন")}
                  className="text-rose-500 hover:text-rose-700"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={savePackage} className="grid gap-2.5 border-t border-slate-100 pt-4 sm:grid-cols-4">
          <input
            required
            placeholder={L("Package name", "প্যাকেজের নাম")}
            value={newPkg.name}
            onChange={(e) => setNewPkg({ ...newPkg, name: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm sm:col-span-2"
          />
          <input
            placeholder={L("Bangla name (optional)", "বাংলা নাম (ঐচ্ছিক)")}
            aria-label={L("Bangla package name", "প্যাকেজের বাংলা নাম")}
            value={newPkg.nameBn}
            onChange={(e) => setNewPkg({ ...newPkg, nameBn: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm sm:col-span-4"
          />
          <select
            value={newPkg.eventType}
            onChange={(e) => setNewPkg({ ...newPkg, eventType: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="WEDDING">{L("Wedding", "বিয়ে")}</option>
            <option value="HOLUD">{L("Holud", "হলুদ")}</option>
            <option value="CORPORATE">{L("Corporate", "কর্পোরেট")}</option>
            {!["WEDDING", "HOLUD", "CORPORATE"].includes(newPkg.eventType) && (
              <option value={newPkg.eventType}>{tr(EVENT_LABELS, newPkg.eventType)}</option>
            )}
          </select>
          <input
            required
            type="number"
            min={1}
            placeholder={L("Price (BDT)", "দাম (টাকা)")}
            value={newPkg.price}
            onChange={(e) => setNewPkg({ ...newPkg, price: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            placeholder={L("What is included, separated by commas (optional)", "কী কী থাকছে, কমা দিয়ে লিখুন (ঐচ্ছিক)")}
            value={newPkg.inclusions}
            onChange={(e) => setNewPkg({ ...newPkg, inclusions: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm sm:col-span-4"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 sm:col-span-4"
          >
            {editingPkg ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}{" "}
            {editingPkg ? L("Save Package", "প্যাকেজ রাখুন") : L("Add Package", "প্যাকেজ যোগ করুন")}
          </button>
          {editingPkg && (
            <button type="button" onClick={resetPackageForm} className="text-sm font-semibold text-slate-600 sm:col-span-4">
              {L("Cancel editing", "বদল বাতিল")}
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
