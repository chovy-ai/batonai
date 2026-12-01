const form = document.querySelector("#login-form");
const emailInput = document.querySelector("#email");
const passwordInput = document.querySelector("#password");
const rememberInput = document.querySelector("#remember");
const emailError = document.querySelector("#email-error");
const passwordError = document.querySelector("#password-error");
const statusNode = document.querySelector("#form-status");
const submitButton = document.querySelector("#submit");
const togglePassword = document.querySelector("#toggle-password");
const forgotPassword = document.querySelector("#forgot-password");
const signedIn = document.querySelector("#signed-in");
const signedInCopy = document.querySelector("#signed-in-copy");
const backToForm = document.querySelector("#back-to-form");

const savedEmail = window.localStorage.getItem("baton.login.email");
if (savedEmail) {
  emailInput.value = savedEmail;
  rememberInput.checked = true;
}

function setFieldError(input, errorNode, message) {
  const invalid = message.length > 0;
  input.setAttribute("aria-invalid", invalid ? "true" : "false");
  errorNode.hidden = !invalid;
  errorNode.textContent = message;
}

function validateEmail() {
  const value = emailInput.value.trim();
  if (value.length === 0) {
    setFieldError(emailInput, emailError, "请填写邮箱。");
    return false;
  }
  if (!emailInput.checkValidity()) {
    setFieldError(emailInput, emailError, "邮箱格式不正确。");
    return false;
  }
  setFieldError(emailInput, emailError, "");
  return true;
}

function validatePassword() {
  const value = passwordInput.value;
  if (value.length === 0) {
    setFieldError(passwordInput, passwordError, "请填写密码。");
    return false;
  }
  if (value.length < 8) {
    setFieldError(passwordInput, passwordError, "密码至少 8 位。");
    return false;
  }
  setFieldError(passwordInput, passwordError, "");
  return true;
}

function setStatus(message, kind) {
  statusNode.textContent = message;
  statusNode.classList.toggle("is-error", kind === "error");
  statusNode.classList.toggle("is-info", kind === "info");
}

togglePassword.addEventListener("click", () => {
  const showing = passwordInput.type === "text";
  passwordInput.type = showing ? "password" : "text";
  togglePassword.textContent = showing ? "显示" : "隐藏";
  togglePassword.setAttribute("aria-pressed", showing ? "false" : "true");
  passwordInput.focus();
});

forgotPassword.addEventListener("click", () => {
  setStatus("这是静态示例页，没有发送重置邮件。", "info");
});

emailInput.addEventListener("input", () => {
  if (emailInput.getAttribute("aria-invalid") === "true") {
    validateEmail();
  }
});

passwordInput.addEventListener("input", () => {
  if (passwordInput.getAttribute("aria-invalid") === "true") {
    validatePassword();
  }
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const emailOk = validateEmail();
  const passwordOk = validatePassword();
  if (!emailOk || !passwordOk) {
    setStatus("请先修正标出的字段。", "error");
    (emailOk ? passwordInput : emailInput).focus();
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = "正在检查…";
  setStatus("", "info");

  window.setTimeout(() => {
    const email = emailInput.value.trim();
    if (rememberInput.checked) {
      window.localStorage.setItem("baton.login.email", email);
    } else {
      window.localStorage.removeItem("baton.login.email");
    }
    signedInCopy.textContent = `${email} 已通过页面内的格式检查。密码只留在这次输入里，没有上传。`;
    form.hidden = true;
    signedIn.hidden = false;
    submitButton.disabled = false;
    submitButton.textContent = "登录";
    backToForm.focus();
  }, 400);
});

backToForm.addEventListener("click", () => {
  passwordInput.value = "";
  passwordInput.type = "password";
  togglePassword.textContent = "显示";
  togglePassword.setAttribute("aria-pressed", "false");
  signedIn.hidden = true;
  form.hidden = false;
  setStatus("", "info");
  passwordInput.focus();
});
