from pathlib import Path

path = Path('sinag_appadmin/src/main.jsx')
source = path.read_text(encoding='utf8')
source = "import SchoolLocationFields from '../../sinag_shared/SchoolLocationFields';\n" + source
source = source.replace("contact_name: '',", "contact_first_name: '',\n    contact_last_name: '',\n    division: '',")
source = source.replace("school_name: app.school_name,", "application_id: app.id,\n          school_name: app.school_name,")
source = source.replace('DepEd School ID / Code', 'DepEd School ID (6 digits)')
source = source.replace('maxLength={10}\n                            placeholder="e.g. 303123"', 'maxLength={6}\n                            pattern="[0-9]{6}"\n                            placeholder="e.g. 303123"')
start = source.index('                        <label>\n                          DepEd Region / Division')
end = source.index('                        </label>', start) + len('                        </label>')
source = source[:start] + '''                        <SchoolLocationFields region={applyForm.region} division={applyForm.division}
                          onChange={(location) => setApplyForm((form) => ({ ...form, ...location }))} />''' + source[end:]
source = source.replace('Representative Full Name', 'Representative First Name')
source = source.replace('value={applyForm.contact_name}', 'value={applyForm.contact_first_name}')
source = source.replace('contact_name: e.target.value', 'contact_first_name: e.target.value')
source = source.replace('placeholder="e.g. Dr. Maria Santos"', 'placeholder="e.g. Maria"')
anchor = '                        <label>\n                          Official Designation'
source = source.replace(anchor, '''                        <label>
                          Representative Last Name
                          <input required type="text" maxLength={150} value={applyForm.contact_last_name}
                            placeholder="e.g. Santos"
                            onChange={(event) => setApplyForm({ ...applyForm, contact_last_name: event.target.value })} />
                        </label>
''' + anchor)
source = source.replace('<td>{app.region}</td>', '<td>{app.region}<br />{app.division}{app.location_requires_review && <div>Typed location — review required</div>}</td>')
source = source.replace('Region: {selectedAppModal.region}', 'Region: {selectedAppModal.region}<br />Division: {selectedAppModal.division || "Needs review"}{selectedAppModal.location_requires_review && <p>Verify this typed location before approving.</p>}')
source = source.replace('                          DepEd School ID (6 digits)\n', '                          DepEd School ID (6 digits)\n                          <small>Your school’s permanent identifier, found on official school records.</small>\n')
path.write_text(source, encoding='utf8')
