'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import QRCode from 'qrcode';
import { ArrowLeft, Phone, MapPin, Save, Trash2, Check, Lock, QrCode, Copy, ExternalLink, RotateCcw, Undo2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import {
  deleteSandboxMember,
  getSandboxMemberById,
  updateSandboxMember,
} from '@/lib/demo-sandbox';
import type { PermissionMap } from '@/lib/auth/permissions';
import styles from './page.module.css';

const SURVEY_STATUSES = [
  { value: 'CONFIRMED', label: '地址正確', cssClass: 'statusCONFIRMED' },
  { value: 'UPDATED', label: '資料已更新', cssClass: 'statusUPDATED' },
  { value: 'NOT_FOUND', label: '查無此人', cssClass: 'statusNOT_FOUND' },
  { value: 'WRONG_ADDRESS', label: '地址有誤', cssClass: 'statusWRONG_ADDRESS' },
  { value: 'MOVED', label: '已遷移', cssClass: 'statusMOVED' },
  { value: 'DECEASED', label: '已故', cssClass: 'statusDECEASED' },
] as const;

const ALL_STATUS_LABELS: Record<string, string> = {
  PENDING: '待普查',
  CONFIRMED: '地址正確',
  UPDATED: '資料已更新',
  NOT_FOUND: '查無此人',
  WRONG_ADDRESS: '地址有誤',
  MOVED: '已遷移',
  DECEASED: '已故',
  NEW: '新增',
};

const RELATION_SUGGESTIONS = [
  '長子', '次子', '三子', '長女', '次女', '女兒', '配偶', '媳婦', '孫子', '孫女', '兄弟', '姊妹', '晚輩代表',
];

const ADDRESS_LABEL_SUGGESTIONS = [
  '通訊地址', '現居地址', '老家舊址', '二代地址', '戶籍地址', '公司地址',
];

interface MemberData {
  id: string;
  serialNumber: number | null;
  name: string;
  postalCode: string | null;
  city: string;
  district: string | null;
  village: string | null;
  address: string;
  fullAddress: string;
  altAddressLabel: string | null;
  altAddress: string | null;
  phone: string | null;
  contactName: string | null;
  contactRelation: string | null;
  contactPhone: string | null;
  note: string | null;
  reportCode: string | null;
  surveyStatus: string;
  surveyNote: string | null;
  surveyedAt: string | null;
  surveyedBy?: { displayName: string } | null;
}

export default function MemberDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const [member, setMember] = useState<MemberData | null>(null);
  const [canEdit, setCanEdit] = useState(false);
  const [loading, setLoading] = useState(true);

  // Editable fields
  const [name, setName] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [district, setDistrict] = useState('');
  const [village, setVillage] = useState('');
  const [address, setAddress] = useState('');
  const [altAddressLabel, setAltAddressLabel] = useState('');
  const [altAddress, setAltAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactRelation, setContactRelation] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [note, setNote] = useState('');

  // Survey
  const [surveyStatus, setSurveyStatus] = useState('');
  const [surveyNote, setSurveyNote] = useState('');

  // QR Code
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [reportUrl, setReportUrl] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [userPermissions, setUserPermissions] = useState<PermissionMap | null>(null);
  const [isDemo, setIsDemo] = useState(false);
  const [meLoaded, setMeLoaded] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    fetch('/api/me')
      .then((r) => r.json())
      .then((data: { user: { username?: string; permissions?: PermissionMap } }) => {
        setUserPermissions(data.user?.permissions || null);
        setIsDemo(data.user?.username === 'demo');
      })
      .catch(() => {})
      .finally(() => setMeLoaded(true));
  }, []);

  useEffect(() => {
    if (!meLoaded) return;
    if (isDemo) {
      const m = getSandboxMemberById(id);
      if (m) {
        setMember(m);
        setCanEdit(true);
        setName(m.name);
        setPostalCode(m.postalCode || '');
        setDistrict(m.district || '');
        setVillage(m.village || '');
        setAddress(m.address);
        setAltAddressLabel(m.altAddressLabel || '');
        setAltAddress(m.altAddress || '');
        setPhone(m.phone || '');
        setContactName(m.contactName || '');
        setContactRelation(m.contactRelation || '');
        setContactPhone(m.contactPhone || '');
        setNote(m.note || '');
        setSurveyStatus(m.surveyStatus);
        setSurveyNote(m.surveyNote || '');
      } else {
        setMember(null);
      }
      setLoading(false);
      return;
    }
    fetch(`/api/members/${id}`)
      .then((r) => {
        if (!r.ok) throw new Error('Not found');
        return r.json();
      })
      .then((data: { member: MemberData; canEdit?: boolean }) => {
        const m = data.member;
        setMember(m);
        setCanEdit(data.canEdit !== false);
        setName(m.name);
        setPostalCode(m.postalCode || '');
        setDistrict(m.district || '');
        setVillage(m.village || '');
        setAddress(m.address);
        setAltAddressLabel(m.altAddressLabel || '');
        setAltAddress(m.altAddress || '');
        setPhone(m.phone || '');
        setContactName(m.contactName || '');
        setContactRelation(m.contactRelation || '');
        setContactPhone(m.contactPhone || '');
        setNote(m.note || '');
        setSurveyStatus(m.surveyStatus);
        setSurveyNote(m.surveyNote || '');
      })
      .catch(() => {
        setMember(null);
      })
      .finally(() => setLoading(false));
  }, [id, meLoaded, isDemo]);

  useEffect(() => {
    if (!member?.reportCode || typeof window === 'undefined') return;
    const url = `${window.location.origin}/report?code=${member.reportCode}`;
    setReportUrl(url);
    QRCode.toDataURL(url, { width: 220, margin: 1 })
      .then((dataUrl) => setQrDataUrl(dataUrl))
      .catch(() => setQrDataUrl(''));
  }, [member?.reportCode]);

  const handleCopyReportUrl = async () => {
    if (!reportUrl) return;
    try {
      await navigator.clipboard.writeText(reportUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setMessage({ type: 'error', text: '無法自動複製，請手動複製網址' });
    }
  };

  const handleSave = async () => {
    if (!canEdit) return;
    setSaving(true);
    setMessage(null);

    if (isDemo) {
      const updated = updateSandboxMember(id, {
        name,
        postalCode: postalCode.trim() || null,
        district: district.trim() || null,
        village: village.trim() || null,
        address,
        altAddressLabel: altAddressLabel.trim() || null,
        altAddress: altAddress.trim() || null,
        phone: phone || null,
        contactName: contactName.trim() || null,
        contactRelation: contactRelation.trim() || null,
        contactPhone: contactPhone.trim() || null,
        note: note || null,
        surveyStatus: surveyStatus || member?.surveyStatus || 'PENDING',
        surveyNote: surveyNote || null,
        statusChanged: !!surveyStatus && surveyStatus !== member?.surveyStatus,
      });
      if (updated) {
        setMember(updated);
        setSurveyStatus(updated.surveyStatus);
        setSurveyNote(updated.surveyNote || '');
        setMessage({ type: 'success', text: '已儲存（本機練習沙盒，未影響真實資料）' });
        setTimeout(() => setMessage(null), 3500);
      } else {
        setMessage({ type: 'error', text: '找不到此模擬宗親' });
      }
      setSaving(false);
      return;
    }

    try {
      const updateRes = await fetch(`/api/members/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          postalCode: postalCode.trim() || null,
          district: district.trim() || null,
          village: village.trim() || null,
          address,
          altAddressLabel: altAddressLabel.trim() || null,
          altAddress: altAddress.trim() || null,
          phone: phone || null,
          contactName: contactName.trim() || null,
          contactRelation: contactRelation.trim() || null,
          contactPhone: contactPhone.trim() || null,
          note: note || null,
        }),
      });

      if (!updateRes.ok) {
        const err = await updateRes.json();
        throw new Error(err.error || '更新失敗');
      }

      const patchData: { member: MemberData } = await updateRes.json();
      let latestMember = patchData.member;

      const statusChanged = !!surveyStatus && surveyStatus !== member?.surveyStatus;
      const noteChanged = surveyNote !== (member?.surveyNote || '');
      if (statusChanged || noteChanged) {
        const surveyRes = await fetch(`/api/members/${id}/survey`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            surveyStatus: surveyStatus || member?.surveyStatus || 'PENDING',
            surveyNote: surveyNote || null,
          }),
        });

        if (!surveyRes.ok) {
          const err = await surveyRes.json();
          throw new Error(err.error || '普查狀態更新失敗');
        }

        const surveyData: { member: MemberData } = await surveyRes.json();
        latestMember = surveyData.member;
      }

      setMember(latestMember);
      setName(latestMember.name);
      setPostalCode(latestMember.postalCode || '');
      setDistrict(latestMember.district || '');
      setVillage(latestMember.village || '');
      setAddress(latestMember.address);
      setAltAddressLabel(latestMember.altAddressLabel || '');
      setAltAddress(latestMember.altAddress || '');
      setPhone(latestMember.phone || '');
      setContactName(latestMember.contactName || '');
      setContactRelation(latestMember.contactRelation || '');
      setContactPhone(latestMember.contactPhone || '');
      setNote(latestMember.note || '');
      setSurveyStatus(latestMember.surveyStatus);
      setSurveyNote(latestMember.surveyNote || '');

      setMessage({ type: 'success', text: '儲存成功' });
      setTimeout(() => setMessage(null), 3000);
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : '儲存失敗',
      });
    } finally {
      setSaving(false);
    }
  };

  const canDelete = (isDemo || Boolean(userPermissions?.deleteMembers)) && canEdit;

  const handleConfirmDelete = async () => {
    setConfirmDeleteOpen(false);
    setDeleting(true);
    setMessage(null);

    if (isDemo) {
      deleteSandboxMember(id);
      router.push('/members');
      return;
    }

    try {
      const res = await fetch(`/api/members/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || '刪除失敗');
      }
      router.push('/members');
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : '刪除失敗',
      });
      setDeleting(false);
    }
  };

  if (loading) {
    return <div className={styles.page}><p>載入中...</p></div>;
  }

  if (!member) {
    return (
      <div className={styles.page}>
        <p>找不到此宗親資料</p>
        <Link href="/members" className={styles.backLink}>← 返回名單</Link>
      </div>
    );
  }

  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(member.fullAddress)}`;

  return (
    <div className={styles.page}>
      <Link href="/members" className={styles.backLink}>
        <ArrowLeft size={18} aria-hidden="true" /> 返回名單
      </Link>

      <div className={styles.header}>
        <div>
          <h1 className={styles.name}>{member.name}</h1>
          {member.serialNumber && (
            <span className={styles.serialNumber}>序號 #{member.serialNumber}</span>
          )}
        </div>
        {!canEdit && (
          <span className={styles.readonlyBadge}>
            <Lock size={14} aria-hidden="true" /> 僅供檢視
          </span>
        )}
      </div>

      {!canEdit && (
        <div className={styles.readonlyBanner} role="status">
          此筆資料位於「{member.city}」，非您負責的可編修縣市，目前僅供檢視。
        </div>
      )}

      {/* Basic Info Section */}
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>基本資料</h2>
        <div className={styles.fieldGroup}>
          <div className={styles.field}>
            <label className={styles.fieldLabel}>姓名</label>
            <input
              type="text"
              className={styles.fieldInput}
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={!canEdit}
            />
          </div>
          <div className={styles.field}>
            <label className={styles.fieldLabel}>郵遞區號</label>
            <input
              type="text"
              className={styles.fieldInput}
              value={postalCode}
              onChange={(e) => setPostalCode(e.target.value)}
              placeholder="例如 726"
              maxLength={6}
              disabled={!canEdit}
            />
          </div>
          <div className={styles.field}>
            <label className={styles.fieldLabel}>縣市</label>
            <span className={styles.fieldValue}>{member.city}</span>
          </div>
          <div className={styles.field}>
            <label className={styles.fieldLabel}>區/鎮/鄉/市</label>
            <input
              type="text"
              className={styles.fieldInput}
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              placeholder="例如 學甲區"
              disabled={!canEdit}
            />
          </div>
          <div className={styles.field}>
            <label className={styles.fieldLabel}>里/村</label>
            <input
              type="text"
              className={styles.fieldInput}
              value={village}
              onChange={(e) => setVillage(e.target.value)}
              placeholder="例如 中洲里"
              disabled={!canEdit}
            />
          </div>
          <div className={styles.field}>
            <label className={styles.fieldLabel}>地址</label>
            <input
              type="text"
              className={styles.fieldInput}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              disabled={!canEdit}
            />
          </div>
          <div className={styles.field}>
            <label className={styles.fieldLabel}>電話</label>
            <input
              type="tel"
              className={styles.fieldInput}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="電話號碼"
              disabled={!canEdit}
            />
          </div>
          <div className={styles.field}>
            <label className={styles.fieldLabel}>備用地址類型（選填）</label>
            <input
              type="text"
              list="address-label-suggestions"
              className={styles.fieldInput}
              value={altAddressLabel}
              onChange={(e) => setAltAddressLabel(e.target.value)}
              placeholder="例如 通訊地址、現居地址、老家舊址"
              disabled={!canEdit}
            />
            <datalist id="address-label-suggestions">
              {ADDRESS_LABEL_SUGGESTIONS.map((label) => (
                <option key={label} value={label} />
              ))}
            </datalist>
          </div>
          <div className={styles.field}>
            <label className={styles.fieldLabel}>備用／第二地址（選填）</label>
            <input
              type="text"
              className={styles.fieldInput}
              value={altAddress}
              onChange={(e) => setAltAddress(e.target.value)}
              placeholder="若原地址欄有雙地址，可將第二組移至此"
              disabled={!canEdit}
            />
          </div>
        </div>
      </div>

      {/* Second-Generation / Alternate Contact Section */}
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>二代／替代聯絡人</h2>
        <p className={styles.sectionHint}>
          原登記人若為上一代長輩、年長或已逝，可於此記錄實際聯繫窗口，保留原名冊姓名供族譜對照。
        </p>
        <div className={styles.fieldGroup}>
          <div className={styles.field}>
            <label className={styles.fieldLabel}>聯絡人姓名</label>
            <input
              type="text"
              className={styles.fieldInput}
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder="例如 陳俊銘"
              disabled={!canEdit}
            />
          </div>
          <div className={styles.field}>
            <label className={styles.fieldLabel}>與原登記人關係</label>
            <input
              type="text"
              list="relation-suggestions"
              className={styles.fieldInput}
              value={contactRelation}
              onChange={(e) => setContactRelation(e.target.value)}
              placeholder="例如 長子、女兒、配偶"
              disabled={!canEdit}
            />
            <datalist id="relation-suggestions">
              {RELATION_SUGGESTIONS.map((rel) => (
                <option key={rel} value={rel} />
              ))}
            </datalist>
          </div>
          <div className={styles.field}>
            <label className={styles.fieldLabel}>聯絡人電話</label>
            <input
              type="tel"
              className={styles.fieldInput}
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="例如 0912-345-678"
              disabled={!canEdit}
            />
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>快速動作</h2>
        <div className={styles.fieldGroup}>
          {phone && (
            <div className={styles.field}>
              <a href={`tel:${phone}`} className={styles.actionLink}>
                <Phone size={18} aria-hidden="true" /> 撥打電話：{phone}
              </a>
            </div>
          )}
          {contactPhone && (
            <div className={styles.field}>
              <a href={`tel:${contactPhone}`} className={styles.actionLink}>
                <Phone size={18} aria-hidden="true" /> 撥打聯絡人{contactName ? `（${contactName}）` : ''}：{contactPhone}
              </a>
            </div>
          )}
          <div className={styles.field}>
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.actionLink}
            >
              <MapPin size={18} aria-hidden="true" /> 在 Google Maps 開啟主地址
            </a>
          </div>
          {altAddress && (
            <div className={styles.field}>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(altAddress)}`}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.actionLink}
              >
                <MapPin size={18} aria-hidden="true" /> 在 Google Maps 開啟{altAddressLabel || '備用地址'}
              </a>
            </div>
          )}
        </div>
      </div>

      {/* Self-report QR Code */}
      {member.reportCode && (
        <div className={styles.section}>
          <h2 className={styles.sectionTitle}>
            <QrCode size={18} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} aria-hidden="true" />
            專屬自主回報 QR Code
          </h2>
          <p className={styles.sectionHint}>
            寄發通知單、明信片或透過 LINE 傳給此宗親及其家屬，掃碼後即可自行補填電話與二代聯絡人（進入審核區待確認）。
          </p>
          <div className={styles.qrCard}>
            {qrDataUrl && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={qrDataUrl} alt={`${member.name} 專屬回報 QR Code`} className={styles.qrImage} />
            )}
            <div className={styles.qrInfo}>
              <div className={styles.qrCodeBadge}>回報代碼：{member.reportCode}</div>
              <div className={styles.qrUrl}>{reportUrl}</div>
              <div className={styles.qrActions}>
                <button type="button" className={styles.qrActionBtn} onClick={handleCopyReportUrl}>
                  <Copy size={16} aria-hidden="true" />
                  {copiedLink ? '已複製連結' : '複製專屬連結'}
                </button>
                <a
                  href={`/report?code=${member.reportCode}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.qrActionBtn}
                >
                  <ExternalLink size={16} aria-hidden="true" />
                  預覽回報頁
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Survey Section */}
      <div className={styles.section}>
        <div className={styles.surveyHeaderRow}>
          <h2 className={styles.sectionTitle} style={{ marginBottom: 0, paddingBottom: 0, borderBottom: 'none' }}>
            普查狀態
          </h2>
          <span className={styles.currentStatusBadge}>
            已儲存：{ALL_STATUS_LABELS[member.surveyStatus] || member.surveyStatus}
          </span>
        </div>
        <div className={styles.surveyDivider} />

        <div className={styles.statusButtons}>
          {SURVEY_STATUSES.map((s) => {
            const isSelected = surveyStatus === s.value;
            const hasSelection = surveyStatus !== 'PENDING' && surveyStatus !== '';
            let btnClass = `${styles.statusBtn} ${styles[s.cssClass]}`;
            if (isSelected) btnClass += ` ${styles.statusBtnSelected}`;
            else if (hasSelection && surveyStatus !== 'PENDING') btnClass += ` ${styles.statusBtnUnselected}`;

            return (
              <button
                key={s.value}
                type="button"
                aria-pressed={isSelected}
                className={btnClass}
                onClick={() => canEdit && setSurveyStatus(s.value)}
                disabled={!canEdit}
              >
                {isSelected && <Check size={18} aria-hidden="true" />}
                <span>{s.label}</span>
              </button>
            );
          })}
        </div>

        {canEdit && (surveyStatus !== member.surveyStatus || member.surveyStatus !== 'PENDING') && (
          <div className={styles.restoreRow}>
            {surveyStatus !== member.surveyStatus && (
              <button
                type="button"
                className={styles.restoreBtn}
                onClick={() => {
                  setSurveyStatus(member.surveyStatus);
                  setSurveyNote(member.surveyNote || '');
                }}
              >
                <Undo2 size={16} aria-hidden="true" />
                恢復原狀態（{ALL_STATUS_LABELS[member.surveyStatus] || member.surveyStatus}）
              </button>
            )}
            {(surveyStatus !== 'PENDING' || member.surveyStatus !== 'PENDING') && surveyStatus !== 'PENDING' && (
              <button
                type="button"
                className={styles.resetPendingBtn}
                onClick={() => setSurveyStatus('PENDING')}
              >
                <RotateCcw size={16} aria-hidden="true" />
                重設為「待普查」
              </button>
            )}
            {surveyStatus !== member.surveyStatus && (
              <span className={styles.unsavedHint}>
                已變更為「{ALL_STATUS_LABELS[surveyStatus] || surveyStatus}」，請點下方「儲存」生效
              </span>
            )}
          </div>
        )}

        <div className={styles.field} style={{ marginTop: 'var(--spacing-md)' }}>
          <label className={styles.fieldLabel}>普查備註</label>
          <textarea
            className={styles.fieldTextarea}
            value={surveyNote}
            onChange={(e) => setSurveyNote(e.target.value)}
            placeholder={canEdit ? '輸入備註...' : '無'}
            disabled={!canEdit}
          />
        </div>
      </div>

      {/* Notes Section */}
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>備註</h2>
        <textarea
          className={styles.fieldTextarea}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={canEdit ? '輸入備註...' : '無'}
          disabled={!canEdit}
        />
      </div>

      {message && (
        <p
          className={message.type === 'success' ? styles.successMsg : styles.errorMsg}
          role={message.type === 'error' ? 'alert' : 'status'}
        >
          {message.text}
        </p>
      )}

      {canEdit && (
        <button
          type="button"
          className={styles.saveBtn}
          onClick={handleSave}
          disabled={saving}
        >
          <Save size={20} aria-hidden="true" />
          {saving ? '儲存中...' : '儲存'}
        </button>
      )}

      {canDelete && (
        <button
          type="button"
          className={styles.deleteBtn}
          onClick={() => setConfirmDeleteOpen(true)}
          disabled={deleting}
        >
          <Trash2 size={20} aria-hidden="true" />
          {deleting ? '刪除中...' : '刪除此記錄'}
        </button>
      )}

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="刪除此宗親記錄？"
        message={`確定要永久刪除「${member.name}」的資料嗎？此操作無法復原。`}
        confirmLabel="確認刪除"
        cancelLabel="保留資料"
        variant="danger"
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
}
