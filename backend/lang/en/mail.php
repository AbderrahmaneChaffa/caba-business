<?php

return [
    'greeting' => 'Hello :name,',
    'verify' => [
        'subject' => 'Confirm your email address',
        'intro' => 'Thank you for signing up for Caba Business. Confirm your email address to access your workspace.',
        'action' => 'Confirm my address',
        'expires' => 'This link is valid for :minutes minutes.',
        'ignore' => 'If you did not create an account, ignore this email.',
    ],
    'reset' => [
        'subject' => 'Reset your password',
        'intro' => 'You are receiving this email because a password reset was requested for your account.',
        'action' => 'Choose a new password',
        'expires' => 'This link is valid for :minutes minutes.',
        'ignore' => 'If you did not request this, ignore this email: your password stays unchanged.',
    ],
    'invitation' => [
        'subject' => 'Join :workspace on Caba Business',
        'greeting' => 'Hello,',
        'intro' => ':name invites you to join the workspace ":workspace" with the role ":role".',
        'action' => 'View the invitation',
        'expires' => 'This invitation is valid until :date.',
        'ignore' => 'If you do not know this person, ignore this email.',
    ],
];
