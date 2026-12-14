import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "./api";
import type { AuthUser } from "./api";
import { Camera, Save, UserCircle } from "lucide-react";

interface AccountSettings {
  id: string;
  email: string;
  displayName: string | null;
  designation: string | null;
  role: AuthUser["role"];
  profileImageUrl: string | null;
}

export function AccountSettingsPage({
  user,
  management = false
}: {
  user: AuthUser;
  management?: boolean;
}) {
  const queryClient = useQueryClient();
  const settingsQuery = useQuery<AccountSettings>({
    queryKey: ["account", "settings"],
    queryFn: () => apiRequest<AccountSettings>("/account/settings")
  });

  const [displayName, setDisplayName] = useState(user.displayName ?? "");
  const [email, setEmail] = useState(user.email);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(user.profileImageUrl);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!settingsQuery.data) return;
    setDisplayName(settingsQuery.data.displayName ?? "");
    setEmail(settingsQuery.data.email);
    setImagePreview(settingsQuery.data.profileImageUrl);
  }, [settingsQuery.data]);

  useEffect(() => {
    if (!imageFile) return;
    const url = URL.createObjectURL(imageFile);
    setImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  const originalName = settingsQuery.data?.displayName ?? "";
  const originalEmail = settingsQuery.data?.email ?? user.email;
  const profileChanged =
    displayName.trim() !== originalName ||
    email.trim().toLowerCase() !== originalEmail.toLowerCase();
  const passwordChanged = Boolean(newPassword || confirmPassword);
  const hasChanges = profileChanged || passwordChanged || Boolean(imageFile);

  useEffect(() => {
    if (!hasChanges) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasChanges]);

  const handleImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!["image/jpeg", "image/png"].includes(file.type)) {
      setError("Choose a JPG, JPEG, or PNG image.");
      event.target.value = "";
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError("The image must be 2 MB or smaller.");
      event.target.value = "";
      return;
    }

    setError("");
    setMessage("");
    setImageFile(file);
  };

  const handleSave = async () => {
    setError("");
    setMessage("");

    if (!hasChanges) return;

    if (displayName.trim().length < 2 || displayName.trim().length > 120) {
      setError("Username must contain 2–120 characters.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }

    const emailChanged =
      email.trim().toLowerCase() !== originalEmail.toLowerCase();

    if ((emailChanged || passwordChanged) && !currentPassword) {
      setError("Enter your current password to continue.");
      return;
    }

    if (passwordChanged) {
      if (newPassword.length < 12 || newPassword.length > 128) {
        setError("New password must contain 12–128 characters.");
        return;
      }
      if (newPassword !== confirmPassword) {
        setError("New password and confirmation do not match.");
        return;
      }
    }

    setSaving(true);
    const completed: string[] = [];

    try {
      if (profileChanged) {
        const updated = await apiRequest<AccountSettings>("/account/settings", {
          method: "PATCH",
          body: JSON.stringify({
            displayName: displayName.trim(),
            email: email.trim(),
            ...(emailChanged ? { currentPassword } : {})
          })
        });

        completed.push("Profile details");
        queryClient.setQueryData(["account", "settings"], updated);
        queryClient.setQueryData<AuthUser | null>(
          ["auth", "me"],
          current => current ? {
            ...current,
            email: updated.email,
            displayName: updated.displayName,
            profileImageUrl: updated.profileImageUrl
          } : current
        );
      }

      if (passwordChanged) {
        const updatedUser = await apiRequest<AuthUser>("/auth/password", {
          method: "POST",
          body: JSON.stringify({ currentPassword, newPassword })
        });

        completed.push("Password");
        queryClient.setQueryData(["auth", "me"], updatedUser);
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      }

      if (imageFile) {
        const formData = new FormData();
        formData.append("image", imageFile);

        const updated = await apiRequest<AccountSettings>(
          "/account/profile-image",
          { method: "POST", body: formData }
        );

        completed.push("Profile picture");
        setImageFile(null);
        setImagePreview(updated.profileImageUrl);
        queryClient.setQueryData(["account", "settings"], updated);
        queryClient.setQueryData<AuthUser | null>(
          ["auth", "me"],
          current => current ? {
            ...current,
            profileImageUrl: updated.profileImageUrl
          } : current
        );
      }

      await queryClient.invalidateQueries({ queryKey: ["account", "settings"] });
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
      setCurrentPassword("");
      setMessage(`Saved successfully: ${completed.join(", ")}.`);
    } catch (err) {
      const reason = err instanceof Error ? err.message : "Unexpected error.";
      setError(completed.length
        ? `${completed.join(", ")} saved, but the next operation failed: ${reason}`
        : reason);
      await queryClient.invalidateQueries({ queryKey: ["account", "settings"] });
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
    } finally {
      setSaving(false);
    }
  };

  if (settingsQuery.isPending) {
    return <section className="account-settings-page">Loading account settings...</section>;
  }

  if (settingsQuery.isError || !settingsQuery.data) {
    return (
      <section className="account-settings-page">
        <p className="field-error" role="alert">
          {settingsQuery.error?.message ?? "Could not load account settings."}
        </p>
        <button className="button button-outline-dark" onClick={() => settingsQuery.refetch()}>
          Try again
        </button>
      </section>
    );
  }

  const initials = (displayName || email).trim().slice(0, 1).toUpperCase();

  return (
    <section className={`account-settings-page${management ? " account-settings-management" : ""}`}>
      <div className="account-settings-heading">
        <span className="eyebrow">YOUR ACCOUNT</span>
        <h1>Account settings</h1>
        <p>Manage your profile information, picture, email and password.</p>
      </div>

      <div className="account-settings-card">
        <h2>Profile picture</h2>
        <p>JPG, JPEG or PNG. Maximum size: 2 MB.</p>
        <div className="account-settings-avatar-row">
          <div className="account-settings-avatar">
            {imagePreview
              ? <img src={imagePreview} alt="Profile preview" />
              : initials
                ? <span>{initials}</span>
                : <UserCircle size={42} />}
          </div>
          <label className="button button-outline-dark account-settings-upload">
            <Camera size={16} /> Choose image
            <input type="file" accept="image/jpeg,image/png" onChange={handleImageChange} />
          </label>
          {imageFile && <span>{imageFile.name}</span>}
        </div>
      </div>

      <div className="account-settings-card">
        <h2>Personal information</h2>
        <div className="account-settings-fields">
          <label>
            Username / display name
            <input value={displayName} onChange={e => setDisplayName(e.target.value)} maxLength={120} />
          </label>
          <label>
            Email address
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} maxLength={254} />
          </label>
          <label>
            Account type
            <input value={settingsQuery.data.role} readOnly />
          </label>
          {settingsQuery.data.designation && (
            <label>
              Designation
              <input value={settingsQuery.data.designation} readOnly />
            </label>
          )}
        </div>
      </div>

      <div className="account-settings-card">
        <h2>Change password</h2>
        <p>Leave the new password fields blank if you do not want to change your password.</p>
        <div className="account-settings-fields">
          <label>
            Current password
            <input type="password" autoComplete="current-password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} />
          </label>
          <label>
            New password
            <input type="password" autoComplete="new-password" minLength={12} maxLength={128} value={newPassword} onChange={e => setNewPassword(e.target.value)} />
          </label>
          <label>
            Confirm new password
            <input type="password" autoComplete="new-password" minLength={12} maxLength={128} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} />
          </label>
        </div>
        <p className="account-settings-hint">Use at least 12 characters.</p>
      </div>

      {error && <p className="field-error account-settings-feedback" role="alert">{error}</p>}
      {message && <p className="account-settings-success account-settings-feedback" role="status">{message}</p>}

      <div className="account-settings-actions">
        <button className="button button-green" type="button" onClick={handleSave} disabled={saving || !hasChanges}>
          <Save size={16} />
          {saving ? "Saving settings..." : "Save settings"}
        </button>
      </div>
    </section>
  );
}
