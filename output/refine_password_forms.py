from pathlib import Path

p = Path('sinag_admin/src/pages/AcceptInvitationPage.jsx')
s = p.read_text(encoding='utf8')
s = "import WebPasswordField, { PasswordRequirements } from '../../../sinag_shared/WebPasswordField';\n" + s
s = s.replace("  const [showPassword, setShowPassword] = useState(false);\n", '')
a = s.index('                <div className="school-form-grid">', s.index('<legend>Secure your account</legend>'))
b = s.index('              </fieldset>', a)
s = s[:a] + '''                <WebPasswordField label="New password" name="password" value={password} autoComplete="new-password"
                  onChange={(event) => setPassword(event.target.value)} placeholder="Create a private password" />
                <WebPasswordField label="Confirm password" name="confirm_password" value={confirmation} autoComplete="new-password"
                  onChange={(event) => setConfirmation(event.target.value)} placeholder="Re-enter your password" />
                <PasswordRequirements requirements={invitation.password_requirements} password={password} confirmation={confirmation} />
''' + s[b:]
p.write_text(s, encoding='utf8')

p = Path('sinag_admin/src/pages/AdminForgotPasswordPage.jsx')
s = p.read_text(encoding='utf8')
s = "import WebPasswordField, { PasswordRequirements } from '../../../sinag_shared/WebPasswordField';\n" + s
a = s.index('            <div className="form-group">\n              <label className="form-label" htmlFor="reset-new-password">')
b = s.index('            {error && (', a)
s = s[:a] + '''            <WebPasswordField label="New password" id="reset-new-password" name="new_password" autoComplete="new-password"
              value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="Create a private password" />
            <PasswordRequirements password={newPassword} />

''' + s[b:]
s = s.replace('newPassword.length < 6', '!newPassword')
p.write_text(s, encoding='utf8')

p = Path('sinag_admin/src/pages/crud/UserCrudPages.jsx')
s = p.read_text(encoding='utf8')
s = "import WebPasswordField from '../../../../sinag_shared/WebPasswordField';\n" + s
a = s.index('              <label className="form-label">Set Temporary Password (Optional)</label>')
b = s.index('              <div className="form-hint">', a)
s = s[:a] + '''              <WebPasswordField label="Temporary password (optional)" name="new_password" autoComplete="new-password"
                required={false} value={newPassword} onChange={(event) => setNewPassword(event.target.value)}
                placeholder="Leave blank to keep the current password" minLength={8} />
''' + s[b:]
p.write_text(s, encoding='utf8')

p = Path('sinag_appadmin/src/main.jsx')
s = p.read_text(encoding='utf8')
s = "import WebPasswordField from '../../sinag_shared/WebPasswordField';\n" + s
a = s.index('                    <label>\n                      Password\n                      <input')
b = s.index('                    </label>', a) + len('                    </label>')
s = s[:a] + '''                    <WebPasswordField label="Password" name="password" autoComplete="current-password" />''' + s[b:]
p.write_text(s, encoding='utf8')
