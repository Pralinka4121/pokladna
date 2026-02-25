// ==========================================================
// PASSWORD DIALOG + CHANGE PIN
// ==========================================================

function requestPassword() { return new Promise((resolve) => { passwordResolve = resolve; document.getElementById('password-display-val').value = ''; document.getElementById('modal-password-dialog').style.display = 'flex'; document.getElementById('password-display-val').focus(); }); }
function resolvePassword(val) { document.getElementById('modal-password-dialog').style.display = 'none'; if(passwordResolve) { passwordResolve(val); passwordResolve = null; } }
function confirmPassword() { resolvePassword(document.getElementById('password-display-val').value); }

function saveNewPassword() { const p=document.getElementById('new-password-input').value; if(p){state.settings.password=p;saveData();showAlert("Heslo změněno");} }
