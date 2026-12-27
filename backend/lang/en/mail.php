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
    'support' => [
        'subject' => 'Support is asking to view “:workspace”',
        'greeting' => 'Hello,',
        'intro' => 'Our support team would like to view your workspace “:workspace” to help you.',
        'reason' => 'Reason: :reason',
        'limits' => 'Nothing is visible without your approval. If you accept, access is read-only, lasts :hours hours at most, and you can stop it at any time.',
        'action' => 'Answer the request',
        'ignore' => 'If you do not answer, access stays closed.',
    ],
    'invoice' => [
        'subject' => 'Invoice :number from :company',
        'greeting' => 'Hello,',
        'intro' => 'Please find attached invoice :number from :company.',
        'reply' => 'This e-mail is sent by Caba Business on behalf of :company.',
    ],
    'credit_note' => [
        'subject' => 'Credit note :number from :company',
        'intro' => 'Please find attached credit note :number from :company.',
    ],
];
