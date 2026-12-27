<?php

return [
    'array' => 'يجب أن يكون الحقل :attribute قائمة.',
    'boolean' => 'يجب أن يكون الحقل :attribute صحيحا أو خطأ.',
    'confirmed' => 'التأكيد غير مطابق.',
    'email' => 'عنوان البريد الإلكتروني غير صالح.',
    'exists' => 'القيمة المختارة للحقل :attribute غير موجودة.',
    'in' => 'القيمة المختارة للحقل :attribute غير صالحة.',
    'integer' => 'يجب أن يكون الحقل :attribute عددا صحيحا.',
    'max' => [
        'string' => 'يجب ألا يتجاوز الحقل :attribute :max حرفا.',
        'numeric' => 'يجب ألا يتجاوز الحقل :attribute :max.',
    ],
    'min' => [
        'string' => 'يجب أن يحتوي الحقل :attribute على :min أحرف على الأقل.',
        'numeric' => 'يجب ألا يقل الحقل :attribute عن :min.',
    ],
    'required' => 'الحقل :attribute إجباري.',
    'required_without' => 'الحقل :attribute إجباري.',
    'size' => [
        'string' => 'يجب أن يحتوي الحقل :attribute على :size أحرف.',
    ],
    'string' => 'يجب أن يكون الحقل :attribute نصا.',
    'timezone' => 'المنطقة الزمنية غير صالحة.',
    'unique' => 'هذه القيمة مستعملة من قبل.',
    'uuid' => 'المعرف غير صالح.',

    'custom' => [
        'email' => ['unique' => 'يوجد حساب بهذا البريد الإلكتروني.'],
    ],

    'attributes' => [
        'name' => 'الاسم',
        'workspace_name' => 'اسم المؤسسة',
        'email' => 'البريد الإلكتروني',
        'password' => 'كلمة المرور',
        'current_password' => 'كلمة المرور الحالية',
        'phone' => 'الهاتف',
        'locale' => 'اللغة',
        'timezone' => 'المنطقة الزمنية',
        'role_id' => 'الدور',
    ],
];
