from pathlib import Path

path = Path('sinag_appadmin/src/main.jsx')
source = path.read_text(encoding='utf8')
start = source.index('                    <form onSubmit={handleSchoolApplicationSubmit}>')
end = source.index('</form>', start) + len('</form>')
source = source[:start] + '''                    <form className="school-form" onSubmit={handleSchoolApplicationSubmit}>
                      <fieldset className="school-form-section">
                        <legend>School details</legend>
                        <div className="school-form-grid">
                          <div className="school-field">
                            <label className="school-field-label" htmlFor="apply-school-name">Official School Name</label>
                            <input id="apply-school-name" required maxLength={150} placeholder="e.g. Cebu City National Science High School"
                              value={applyForm.school_name} onChange={(event) => setApplyForm({ ...applyForm, school_name: event.target.value })} />
                          </div>
                          <div className="school-field">
                            <label className="school-field-label" htmlFor="apply-school-id">DepEd School ID</label>
                            <input id="apply-school-id" required maxLength={6} pattern="[0-9]{6}" inputMode="numeric" aria-describedby="apply-school-id-help"
                              placeholder="e.g. 303123" value={applyForm.school_code}
                              onChange={(event) => setApplyForm({ ...applyForm, school_code: event.target.value })} />
                            <small className="school-field-help" id="apply-school-id-help">The six-digit identifier on your official school records.</small>
                          </div>
                          <SchoolLocationFields region={applyForm.region} division={applyForm.division}
                            onChange={(location) => setApplyForm((form) => ({ ...form, ...location }))} />
                        </div>
                      </fieldset>
                      <fieldset className="school-form-section">
                        <legend>School representative</legend>
                        <div className="school-form-grid">
                          <div className="school-field">
                            <label className="school-field-label" htmlFor="apply-first-name">First Name</label>
                            <input id="apply-first-name" required maxLength={150} autoComplete="given-name" placeholder="e.g. Maria"
                              value={applyForm.contact_first_name} onChange={(event) => setApplyForm({ ...applyForm, contact_first_name: event.target.value })} />
                          </div>
                          <div className="school-field">
                            <label className="school-field-label" htmlFor="apply-last-name">Last Name</label>
                            <input id="apply-last-name" required maxLength={150} autoComplete="family-name" placeholder="e.g. Santos"
                              value={applyForm.contact_last_name} onChange={(event) => setApplyForm({ ...applyForm, contact_last_name: event.target.value })} />
                          </div>
                          <div className="school-field school-field-wide">
                            <label className="school-field-label" htmlFor="apply-designation">Official Designation</label>
                            <select id="apply-designation" value={applyForm.contact_role} onChange={(event) => setApplyForm({ ...applyForm, contact_role: event.target.value })}>
                              <option>School Principal / Head</option>
                              <option>Math Department Head</option>
                              <option>School ICT Coordinator</option>
                              <option>Division / District Representative</option>
                            </select>
                          </div>
                          <div className="school-field school-field-wide">
                            <label className="school-field-label" htmlFor="apply-email">Official School / DepEd Email Address</label>
                            <input id="apply-email" required type="email" autoComplete="email" placeholder="principal@school.edu.ph"
                              value={applyForm.email} onChange={(event) => setApplyForm({ ...applyForm, email: event.target.value })} />
                          </div>
                        </div>
                      </fieldset>
                      {applyError && <p className="error" role="alert">{applyError}</p>}
                      <button className="btn-full" type="submit" disabled={busy}>
                        <Send size={15} />{busy ? 'Submitting Application...' : 'Submit School Onboarding Application'}
                      </button>
                    </form>''' + source[end:]
path.write_text(source, encoding='utf8')

path = Path('sinag_admin/src/pages/AcceptInvitationPage.jsx')
source = path.read_text(encoding='utf8')
start = source.index('            <form onSubmit={submit}>')
end = source.index('              {error && (', start)
source = source[:start] + '''            <form className="school-form" onSubmit={submit}>
              <fieldset className="school-form-section">
                <legend>School details</legend>
                <div className="school-form-grid">
                  <div className="school-field school-field-wide">
                    <label className="school-field-label" htmlFor="school_code">DepEd School ID</label>
                    <input className="form-input" id="school_code" name="school_code" defaultValue={invitation.school_code || ''}
                      readOnly={Boolean(invitation.school_code)} required pattern="[0-9]{6}" maxLength={6} inputMode="numeric"
                      aria-describedby="school-code-help" placeholder="e.g. 301234" />
                    <small className="school-field-help" id="school-code-help">Your school’s permanent six-digit identifier, found on official school records.</small>
                  </div>
                  <SchoolLocationFields {...location} onChange={setLocation} readOnly={Boolean(invitation.school_code)} />
                  {invitation.school_code && <p className="school-field-help school-field-wide">Contact App Admin if these approved details need correction.</p>}
                </div>
              </fieldset>
              <fieldset className="school-form-section">
                <legend>Secure your account</legend>
                <div className="school-form-grid">
                  {[['password', 'Create Password'], ['confirm_password', 'Confirm Password']].map(([name, label]) => (
                    <div className="school-field school-field-wide" key={name}>
                      <label className="school-field-label" htmlFor={name}>{label}</label>
                      <input className="form-input" id={name} name={name} required autoComplete="new-password"
                        type={showPassword ? 'text' : 'password'} value={name === 'password' ? password : confirmation}
                        onChange={(event) => name === 'password' ? setPassword(event.target.value) : setConfirmation(event.target.value)} />
                    </div>
                  ))}
                  <label className="school-checkbox school-field-wide">
                    <input type="checkbox" checked={showPassword} onChange={(event) => setShowPassword(event.target.checked)} />Show passwords
                  </label>
                  <div className="school-password-help school-field-wide">
                    <small className="school-field-help">Password requirements</small>
                    <ul>{(invitation.password_requirements || []).map((text) => <li key={text}>{text}</li>)}</ul>
                    {password && <p className="school-field-help" role="status">{password.length >= 16 ? 'Long passphrase length.' : password.length >= 12 ? 'Good length.' : 'Consider a longer passphrase.'} All requirements are checked when you submit.</p>}
                    {confirmation && <p className="school-field-help" role="status">{password === confirmation ? 'Passwords match.' : 'Passwords do not match yet.'}</p>}
                  </div>
                </div>
              </fieldset>

''' + source[end:]
source = source.replace('maxWidth: 480,', 'maxWidth: 560,')
path.write_text(source, encoding='utf8')
