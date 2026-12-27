<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Password;

class AuthRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, \Illuminate\Contracts\Validation\ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [];
    }
}

class RegisterRequest extends AuthRequest
{
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', 'unique:users'],
            'password' => ['required', 'confirmed', Password::defaults()],
            'locale' => ['sometimes', 'string', 'in:fr,ar,en'],
            'timezone' => ['sometimes', 'string', 'max:50'],
        ];
    }
}

class LoginRequest extends AuthRequest
{
    public function rules(): array
    {
        return [
            'email' => ['required', 'email'],
            'password' => ['required'],
            'remember' => ['sometimes', 'boolean'],
            'workspace_id' => ['sometimes', 'uuid', 'exists:workspaces,id'],
        ];
    }
}

class ForgotPasswordRequest extends AuthRequest
{
    public function rules(): array
    {
        return [
            'email' => ['required', 'email'],
        ];
    }
}

class ResetPasswordRequest extends AuthRequest
{
    public function rules(): array
    {
        return [
            'token' => ['required'],
            'email' => ['required', 'email'],
            'password' => ['required', 'confirmed', Password::defaults()],
        ];
    }
}

class VerifyEmailRequest extends AuthRequest
{
    public function rules(): array
    {
        return [
            'id' => ['required', 'uuid'],
            'hash' => ['required'],
            'signature' => ['required'],
        ];
    }
}

class EnableTwoFactorRequest extends AuthRequest
{
    public function rules(): array
    {
        return [];
    }
}

class DisableTwoFactorRequest extends AuthRequest
{
    public function rules(): array
    {
        return [
            'code' => ['required', 'string', 'size:6'],
        ];
    }
}