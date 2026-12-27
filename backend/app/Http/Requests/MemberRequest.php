<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class MemberRequest extends FormRequest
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

class StoreMemberRequest extends MemberRequest
{
    public function rules(): array
    {
        return [
            'user_id' => ['sometimes', 'required', 'uuid', 'exists:users,id'],
            'email' => ['sometimes', 'required', 'email'],
            'role_id' => ['required', 'uuid', 'exists:roles,id'],
        ];
    }

    public function withValidator($validator)
    {
        $validator->sometimes('user_id', 'required_without:email');
    }
}

class UpdateMemberRequest extends MemberRequest
{
    public function rules(): array
    {
        return [
            'role_id' => ['sometimes', 'uuid', 'exists:roles,id'],
            'status' => ['sometimes', 'string', 'in:active,inactive'],
        ];
    }
}