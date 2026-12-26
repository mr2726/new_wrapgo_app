import {t} from '../../i18n/translate';
export const INITIAL_SIGNIN_VALUES = {
    email: '',
    password: '',
};

export const SIGNIN_FIELDS = [
    {
        key: 'email',
        label: t("Email"),
        icon: 'mail',
        isPassword: false,
        type: 'email-address',
        autoCapitalize: 'none',
    },
    {
        key: 'password',
        label: t("Password"),
        icon: 'lock',
        isPassword: true,
    },
];

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateSignInForm(emailValue, passwordValue) {
    const errors = {};
    const nextEmail = emailValue.trim();

    if (!nextEmail) {
        errors.email = t("Email is required");
    } else if (!emailRegex.test(nextEmail)) {
        errors.email = t("Enter a valid email address");
    }

    if (!passwordValue) {
        errors.password = t("Password is required");
    }

    return errors;
}
