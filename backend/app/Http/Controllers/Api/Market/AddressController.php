<?php

namespace App\Http\Controllers\Api\Market;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Market\Phone;
use App\Market\Wilayas;
use App\Models\CustomerAddress;
use App\Models\User;
use Closure;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

/** Adresses de livraison d'un acheteur. La premiere est l'adresse habituelle, jusqu'a ce qu'il en choisisse une autre. */
class AddressController extends Controller
{
    private const FIELDS = ['id', 'label', 'contact_name', 'contact_phone', 'wilaya', 'commune', 'address', 'is_default'];

    public function index(Request $request): JsonResponse
    {
        return $this->all($request->user());
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        $user = $request->user();

        $this->alone($user, function () use ($user, $data) {
            $count = $this->of($user)->count();
            if ($count >= CustomerAddress::MAX) {
                throw new ApiException(409, 'TOO_MANY_ADDRESSES', 'Delete an address before adding another one.');
            }
            $address = new CustomerAddress($data);
            $address->user_id = $user->id;
            $this->save($user, $address, $count === 0 || $data['is_default']);
        });

        return $this->all($user)->setStatusCode(201);
    }

    public function update(Request $request, string $address): JsonResponse
    {
        $data = $this->validated($request);
        $user = $request->user();

        $this->alone($user, function () use ($user, $address, $data) {
            $known = $this->of($user)->findOrFail($address);
            // L'adresse habituelle le reste jusqu'a ce qu'une autre la remplace
            $this->save($user, $known->fill($data), $data['is_default'] || $known->getOriginal('is_default'));
        });

        return $this->all($user);
    }

    public function destroy(Request $request, string $address): Response
    {
        $user = $request->user();

        $this->alone($user, function () use ($user, $address) {
            $this->of($user)->findOrFail($address)->delete();
            if (!$this->of($user)->where('is_default', true)->exists()) {
                $this->of($user)->latest()->orderBy('id')->first()?->update(['is_default' => true]);
            }
        });

        return response()->noContent();
    }

    private function save(User $user, CustomerAddress $address, bool $isDefault): void
    {
        if ($isDefault) {
            $this->of($user)->where('is_default', true)->whereKeyNot($address->id)->update(['is_default' => false]);
        }
        $address->fill(['is_default' => $isDefault])->save();
    }

    /** Une modification a la fois par compte : le nombre d'adresses et l'adresse habituelle en dependent. */
    private function alone(User $user, Closure $work): void
    {
        DB::transaction(function () use ($user, $work) {
            User::whereKey($user->id)->lockForUpdate()->firstOrFail(['id']);
            $work();
        });
    }

    /** @return Builder<CustomerAddress> */
    private function of(User $user): Builder
    {
        return CustomerAddress::where('user_id', $user->id);
    }

    private function all(User $user): JsonResponse
    {
        return response()->json(['data' => $this->of($user)->orderByDesc('is_default')->orderByDesc('created_at')->orderBy('id')->get(self::FIELDS)]);
    }

    /** @return array<string, mixed> */
    private function validated(Request $request): array
    {
        return [
            'is_default' => false,
            ...$request->validate([
                'label' => ['nullable', 'string', 'max:40'],
                'contact_name' => ['required', 'string', 'min:2', 'max:120'],
                'contact_phone' => ['required', ...Phone::rules()],
                'wilaya' => ['required', ...Wilayas::RULE],
                'commune' => ['nullable', 'string', 'max:80'],
                'address' => ['required', 'string', 'max:255'],
                'is_default' => ['sometimes', 'boolean'],
            ]),
        ];
    }
}
