<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ExpenseCategoryResource;
use App\Models\ExpenseCategory;
use App\Models\Workspace;
use App\Rules\InWorkspace;
use App\Support\References;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Str;

/**
 * Categories de depenses communes, en lecture seule, et categories ajoutees par l'espace.
 */
class ExpenseCategoryController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        return ExpenseCategoryResource::collection(ExpenseCategory::orderBy('sort_order')->orderBy('name')->get());
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate($this->rules('required'));

        $category = ExpenseCategory::create([
            ...$data,
            'slug' => ltrim(Str::slug($data['name']) . '-' . Str::lower(Str::random(6)), '-'),
            'sort_order' => 100,
        ]);

        return (new ExpenseCategoryResource($category->refresh()))->response()->setStatusCode(201);
    }

    public function update(Request $request, Workspace $workspace, string $expenseCategory): ExpenseCategoryResource
    {
        $category = ExpenseCategory::findOrFail($expenseCategory);
        $category->update($request->validate($this->rules('sometimes', $category->id)));

        return new ExpenseCategoryResource($category);
    }

    public function destroy(Workspace $workspace, string $expenseCategory): Response
    {
        $category = ExpenseCategory::findOrFail($expenseCategory);
        References::forbid($category, 'This category is in use. Deactivate it instead.');
        $category->delete();

        return response()->noContent();
    }

    private function rules(string $presence, ?string $ignoredId = null): array
    {
        return [
            'name' => [$presence, 'string', 'max:150', InWorkspace::uniqueAmongVisible('expense_categories', 'name', $ignoredId)],
            'description' => ['nullable', 'string', 'max:1000'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
