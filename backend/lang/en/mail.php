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
    'subscription' => [
        'action' => 'View my subscription',
        'trial_ending' => [
            'subject' => 'The trial of “:workspace” ends on :date',
            'intro' => 'The trial period of your workspace “:workspace” ends on :date.',
            'next' => 'Choose a plan before that date to continue without interruption. Otherwise your data can still be read and exported, but nothing new can be recorded.',
        ],
        'trial_ended' => [
            'subject' => 'The trial of “:workspace” has ended',
            'intro' => 'The trial period of your workspace “:workspace” has ended.',
            'next' => 'Your data is kept: you can read and export it. To record new operations, choose a plan, even the free one.',
        ],
        'ending' => [
            'subject' => 'Your subscription ends on :date',
            'intro' => 'The paid period of your workspace “:workspace” (:plan plan) ends on :date.',
            'next' => 'To renew it, make your transfer and send its proof from the Subscription page. After that date you still have :days days to pay.',
        ],
        'past_due' => [
            'subject' => '“:workspace” is now read-only',
            'intro' => 'The paid period of your workspace “:workspace” has ended and was not renewed.',
            'next' => 'Your data is kept: you can read and export it. Full access returns as soon as your payment is approved.',
        ],
        'payment_approved' => [
            'subject' => 'Your payment is approved',
            'intro' => 'Your payment for the workspace “:workspace” has been received.',
            'next' => 'The :plan plan is paid until :date. Thank you.',
        ],
        'payment_rejected' => [
            'subject' => 'Your proof of payment could not be accepted',
            'intro' => 'The proof sent for the workspace “:workspace” could not be accepted. Reason: :reason',
            'next' => 'You can send another one from the Subscription page.',
        ],
    ],
    'summary' => [
        'subject' => 'Your morning summary · :workspace',
        'intro' => 'Here is what needs your attention in “:workspace”.',
        'action' => 'See my notifications',
        'stop' => 'You receive this summary because you asked for it. You can stop it in Notifications > My choices.',
        'dinar' => 'DA',
        'expense_submitted' => 'Expense to approve: :code, :amount, entered by :by.',
        'expense_decided' => [
            'approved' => 'Your expense :code (:amount) was approved by :by.',
            'rejected' => 'Your expense :code (:amount) was rejected by :by. Reason: :reason',
            'cancelled' => 'Your expense :code (:amount) was cancelled by :by. Reason: :reason',
        ],
        'late_customers' => 'Sales past their due date: :count, with :total to collect (:names).',
        'late_purchases' => 'Purchases expected and not received yet: :count (:names).',
        'low_stock' => 'Products at or below their alert level: :count (:names).',
        'member_joined' => ':name joined the team.',
    ],
];
