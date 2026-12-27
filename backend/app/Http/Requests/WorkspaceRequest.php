<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class WorkspaceRequest extends FormRequest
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

class StoreWorkspaceRequest extends WorkspaceRequest
{
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:255'],
            'slug' => ['sometimes', 'string', 'max:255', 'unique:workspaces'],
            'description' => ['sometimes', 'nullable', 'string'],
            'logo' => ['sometimes', 'nullable', 'string', 'max:255'],
            'default_currency' => ['sometimes', 'string', 'size:3', \Illuminate\Validation\Rule::exists('currencies', 'code')->whereNull('workspace_id')],
            'default_locale' => ['sometimes', 'string', 'size:5', 'in:fr,ar,en'],
            'timezone' => ['sometimes', 'string', 'max:50'],
        ];
    }
}

class UpdateWorkspaceRequest extends WorkspaceRequest
{
    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'string', 'max:255'],
            'slug' => ['sometimes', 'string', 'max:255', 'unique:workspaces,slug,' . $this->route('workspace')?->id],
            'description' => ['sometimes', 'nullable', 'string'],
            'logo' => ['sometimes', 'nullable', 'string', 'max:255'],
            'default_currency' => ['sometimes', 'string', 'size:3', \Illuminate\Validation\Rule::exists('currencies', 'code')->whereNull('workspace_id')],
            'default_locale' => ['sometimes', 'string', 'size:5', 'in:fr,ar,en'],
            'timezone' => ['sometimes', 'string', 'max:50'],
        ];
    }
}

class SwitchWorkspaceRequest extends WorkspaceRequest
{
    public function rules(): array
    {
        return [];
    }
}