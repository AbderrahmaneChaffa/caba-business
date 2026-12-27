<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class RoleRequest extends FormRequest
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

class StoreRoleRequest extends RoleRequest
{
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:100', 'unique:roles,name,NULL,id,workspace_id,' . $this->route('workspace')?->id],
            'description' => ['sometimes', 'nullable', 'string'],
            'permissions' => ['sometimes', 'array'],
            'permissions.*' => ['uuid', 'exists:permissions,id'],
            'level' => ['sometimes', 'integer', 'min:0', 'max:100'],
        ];
    }
}

class UpdateRoleRequest extends RoleRequest
{
    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'string', 'max:100', 'unique:roles,name,' . $this->route('role')?->id . ',id,workspace_id,' . $this->route('workspace')?->id],
            'description' => ['sometimes', 'nullable', 'string'],
            'permissions' => ['sometimes', 'array'],
            'permissions.*' => ['uuid', 'exists:permissions,id'],
            'level' => ['sometimes', 'integer', 'min:0', 'max:100'],
        ];
    }
}