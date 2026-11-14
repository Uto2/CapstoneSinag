from pathlib import Path
p = Path('sinag_admin/src/pages/LoginPage.jsx')
s = p.read_text(encoding='utf8')
s = "import WebPasswordField from '../../../sinag_shared/WebPasswordField';\n" + s
s = s.replace("  const [showPw, setShowPw] = useState(false);\n", '')
for name in ['Key', 'Eye', 'EyeOff']:
    s = s.replace(f'  {name},\n', '')
a = s.index('            <div className="form-group" style={{ marginBottom: 20 }}>')
b = s.index('            {error && (', a)
s = s[:a] + '''            <WebPasswordField label="Password" id="admin-password" value={password}
              onChange={(event) => setPassword(event.target.value)} />
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 18 }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/forgot-password')}>Forgot password?</button>
            </div>

''' + s[b:]
p.write_text(s, encoding='utf8')
